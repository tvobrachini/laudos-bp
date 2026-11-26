import { seal, unseal, createVault, openVault, rewrapVault } from './crypto.js';
import { get, set } from './util.js';
import { migrateVistoria } from './migrate.js';

const DB_NAME = 'laudos-bp';
const VERSION = 3;

// Every stored value is a sealed envelope: { [SEALED]: Blob, ...key and index
// fields }. The key path and index fields stay in plaintext so lookups keep
// working; the full value, those fields included, is inside the ciphertext.
// This is generic over stores: the fields to copy come from each store's own
// keyPath and indexes. The one plaintext value is the vault header.
const SEALED = '\u0000sealed';
const VAULT_KEY = 'vault';

let dataKey = null; // non-extractable CryptoKey, memory only

export class LockedError extends Error {
  constructor() { super('Os dados estão bloqueados.'); }
}

let dbPromise;
function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('vistorias')) db.createObjectStore('vistorias', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('config')) db.createObjectStore('config');
      if (!db.objectStoreNames.contains('fotos')) db.createObjectStore('fotos', { keyPath: 'id' }).createIndex('vistoriaId', 'vistoriaId');
      if (!db.objectStoreNames.contains('assinados')) db.createObjectStore('assinados', { keyPath: 'id' }).createIndex('vistoriaId', 'vistoriaId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let value;
    t.oncomplete = () => resolve(value);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('Transação abortada'));
    value = fn(t);
  });
}

const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

function cursorAll(source, query, out, store) {
  source.openCursor(query).onsuccess = (e) => {
    const cur = e.target.result;
    if (!cur) return;
    out.push({ store, primaryKey: cur.primaryKey, value: cur.value });
    cur.continue();
  };
  return out;
}

const aad = (store, primaryKey) => JSON.stringify([store, primaryKey]);
const isVault = (store, primaryKey) => store === 'config' && primaryKey === VAULT_KEY;

function requireKey() {
  if (!dataKey) throw new LockedError();
  return dataKey;
}

async function shapesOf(stores) {
  const db = await open();
  const t = db.transaction(stores);
  return Object.fromEntries(stores.map((name) => {
    const s = t.objectStore(name);
    const fields = [s.keyPath, ...[...s.indexNames].map((i) => s.index(i).keyPath)].flat().filter(Boolean);
    return [name, { keyPath: s.keyPath, fields }];
  }));
}

/** Turns a put {store, value, key?} into the arguments of IDBObjectStore.put. */
async function sealPut(shape, { store, value, key }) {
  const primaryKey = shape.keyPath ? get(value, shape.keyPath) : key;
  const envelope = { [SEALED]: await seal(requireKey(), value, aad(store, primaryKey)) };
  for (const f of shape.fields) {
    const x = get(value, f);
    if (x !== undefined) set(envelope, f, x);
  }
  return { store, args: shape.keyPath ? [envelope] : [envelope, key] };
}

async function sealAll(ops) {
  const shapes = await shapesOf([...new Set(ops.map((o) => o.store))]);
  return Promise.all(ops.map((o) => ('value' in o ? sealPut(shapes[o.store], o) : o)));
}

const putSealed = (s, op) => s.put(...op.args);

/**
 * Applies puts ({store, value, key?}) and deletes ({store, delete}) in one transaction.
 * Values are sealed before the transaction opens: IndexedDB commits a
 * transaction as soon as it waits on anything but its own requests.
 */
async function write(ops) {
  if (!ops.length) return;
  const sealed = await sealAll(ops);
  return tx([...new Set(ops.map((o) => o.store))], 'readwrite', (t) => {
    for (const op of sealed) {
      const s = t.objectStore(op.store);
      if (op.args) putSealed(s, op);
      else s.delete(op.delete);
    }
  });
}

async function openRecord({ store, primaryKey, value }) {
  if (!value?.[SEALED]) return value; // plaintext written before the vault existed
  return unseal(requireKey(), value[SEALED], aad(store, primaryKey));
}

const readOne = async (store, key) =>
  openRecord({ store, primaryKey: key, value: await tx(store, 'readonly', (t) => request(t.objectStore(store).get(key))) });

async function readAll(store, { index, query } = {}) {
  const raw = await tx(store, 'readonly', (t) => {
    const s = t.objectStore(store);
    return cursorAll(index ? s.index(index) : s, query, [], store);
  });
  return Promise.all(raw.map(openRecord));
}

// ---------- vault ----------

const readVault = () => tx('config', 'readonly', (t) => request(t.objectStore('config').get(VAULT_KEY)));

export const isLocked = () => !dataKey;
export const lock = () => { dataKey = null; };

/** 'none' (no PIN yet), 'locked' or 'unlocked', plus how the secret is typed. */
export async function vaultState() {
  const header = await readVault();
  return { state: !header ? 'none' : dataKey ? 'unlocked' : 'locked', entrada: header?.entrada ?? 'pin' };
}

/**
 * Seals every plaintext record and, on first setup, writes the vault header,
 * all in one transaction. A crash before commit leaves the data as it was; a
 * second run finds nothing left to seal. Safe to call on every unlock.
 */
async function sealPlaintext(header) {
  const stores = (await open()).objectStoreNames;
  const names = [...stores];
  const raw = await tx(names, 'readonly', (t) => {
    const out = [];
    for (const n of names) cursorAll(t.objectStore(n), undefined, out, n);
    return out;
  });
  const plain = raw.filter((r) => !r.value?.[SEALED] && !isVault(r.store, r.primaryKey));
  if (!plain.length && !header) return;
  const shapes = await shapesOf(names);
  const sealed = await Promise.all(
    plain.map((r) => sealPut(shapes[r.store], { store: r.store, value: r.value, key: shapes[r.store].keyPath ? undefined : r.primaryKey }))
  );
  await tx(names, 'readwrite', (t) => {
    // add() aborts the whole transaction if another tab set a PIN meanwhile.
    if (header) t.objectStore('config').add(header, VAULT_KEY);
    sealed.forEach((op, i) => {
      const s = t.objectStore(op.store);
      // Skip a record that was sealed by someone else since it was read.
      s.get(plain[i].primaryKey).onsuccess = (e) => { if (!e.target.result?.[SEALED]) putSealed(s, op); };
    });
  });
}

/** First run: creates the vault and encrypts any data saved before it existed. */
export async function setup(secret, entrada) {
  const vault = await createVault(secret, entrada);
  dataKey = vault.key;
  try {
    await sealPlaintext(vault.header);
  } catch (err) {
    dataKey = null;
    throw err;
  }
}

/** Throws WrongSecret on a wrong PIN; nothing is decrypted to find out. */
export async function unlock(secret) {
  dataKey = await openVault(await readVault(), secret);
  await sealPlaintext();
}

/**
 * Rewraps the data key under a new secret. One header write, so it is atomic
 * and records are not re-encrypted. Throws WrongSecret if `oldSecret` is wrong.
 */
export async function changeSecret(oldSecret, newSecret, entrada) {
  const header = await rewrapVault(await readVault(), oldSecret, newSecret, entrada);
  await tx('config', 'readwrite', (t) => { t.objectStore('config').put(header, VAULT_KEY); });
}

/** Deletes the whole database. The only way out of a forgotten PIN. */
export async function wipe() {
  (await open()).close();
  dbPromise = undefined;
  dataKey = null;
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Feche as outras abas do Laudos BP e tente de novo.'));
  });
}

// ---------- data ----------

// Records saved by older versions are migrated on every read; the next save persists it.
export const listVistorias = async () => (await readAll('vistorias')).map(migrateVistoria);
export const getVistoria = async (id) => migrateVistoria(await readOne('vistorias', id));
export const putVistoria = (v) => write([{ store: 'vistorias', value: v }]);
export const getConfig = (key) => readOne('config', key);
export const putConfig = (key, value) => write([{ store: 'config', key, value }]);

export const putFoto = (foto) => write([{ store: 'fotos', value: foto }]);
export const deleteFoto = (id) => write([{ store: 'fotos', delete: id }]);
export const fotosOf = (vistoriaId) => readAll('fotos', { index: 'vistoriaId', query: vistoriaId });
export const allFotos = () => readAll('fotos');

// Signed PDFs, one record per import. Records are never rewritten: a new
// signature of the same document is a new record (see sign.js).
// { id, vistoriaId, kind, file: Blob, nome, sha256, signatures, sourceHash, docRef, match, importedAt }
// docRef/match: the document reference found in the PDF (docref.js, sign.js matchRef).
export const putAssinado = (rec) => write([{ store: 'assinados', value: rec }]);
export const getAssinado = (id) => readOne('assinados', id);
export const assinadosOf = (vistoriaId) => readAll('assinados', { index: 'vistoriaId', query: vistoriaId });
export const allAssinados = () => readAll('assinados');

export const deleteVistoria = (id) =>
  tx(['vistorias', 'fotos', 'assinados'], 'readwrite', (t) => {
    t.objectStore('vistorias').delete(id);
    for (const store of ['fotos', 'assinados']) {
      t.objectStore(store).index('vistoriaId').openKeyCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
        const cur = e.target.result;
        if (cur) { t.objectStore(store).delete(cur.primaryKey); cur.continue(); }
      };
    }
  });

export const importAll = ({ perfil, vistorias, fotos, assinados }) =>
  write([
    ...(perfil ? [{ store: 'config', key: 'perfil', value: perfil }] : []),
    ...vistorias.map((v) => ({ store: 'vistorias', value: v })),
    ...fotos.map((f) => ({ store: 'fotos', value: f })),
    ...assinados.map((r) => ({ store: 'assinados', value: r })),
  ]);
