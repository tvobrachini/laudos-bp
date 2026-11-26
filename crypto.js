// Encryption at rest, WebCrypto only.
//
// A random AES-256-GCM data key encrypts every stored value. A key derived
// from the user's PIN or passphrase (PBKDF2-SHA256) wraps the data key. The
// vault header holds the KDF salt and the wrapped key. It stays in plaintext,
// so unlocking is one PBKDF2 run plus one unwrap. A wrong secret fails the
// unwrap's GCM tag before any data is read. Changing the PIN rewraps the same
// data key, so nothing is re-encrypted.

const enc = new TextEncoder();
const dec = new TextDecoder();

export const KDF_ITERATIONS = 600_000; // OWASP 2023 figure for PBKDF2-HMAC-SHA256
const MIN_ITERATIONS = 310_000;
const MAX_ITERATIONS = 10_000_000; // a hostile backup must not hang the phone
const IV_BYTES = 12;
const BLOB = '\u0000blob';

export class WrongSecret extends Error {
  constructor() { super('PIN ou frase-senha incorreto.'); }
}

const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function deriveWrappingKey(secret, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(secret.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey']
  );
}

async function wrapHeader(dataKey, secret, entrada) {
  const salt = random(16);
  const iv = random(IV_BYTES);
  const kek = await deriveWrappingKey(secret, salt, KDF_ITERATIONS);
  const wrapped = await crypto.subtle.wrapKey('raw', dataKey, kek, { name: 'AES-GCM', iv });
  const header = {
    v: 1,
    entrada,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: KDF_ITERATIONS, salt: toB64(salt) },
    wrap: { name: 'AES-GCM', iv: toB64(iv) },
    wrappedKey: toB64(wrapped),
  };
  return { header, kek };
}

/** Parses a header that may come from a backup file. */
function readHeader(h) {
  const it = h?.kdf?.iterations;
  const ok =
    h?.v === 1 && h.kdf.name === 'PBKDF2' && h.kdf.hash === 'SHA-256' && Number.isInteger(it) &&
    it >= MIN_ITERATIONS && it <= MAX_ITERATIONS && h.wrap?.name === 'AES-GCM' &&
    typeof h.kdf.salt === 'string' && typeof h.wrap.iv === 'string' && typeof h.wrappedKey === 'string';
  if (!ok) throw new TypeError('Cabeçalho de criptografia inválido.');
  return { salt: fromB64(h.kdf.salt), iterations: it, iv: fromB64(h.wrap.iv), wrapped: fromB64(h.wrappedKey) };
}

async function unwrap(header, secret, extractable) {
  const { salt, iterations, iv, wrapped } = readHeader(header);
  const kek = await deriveWrappingKey(secret, salt, iterations);
  try {
    return await crypto.subtle.unwrapKey('raw', wrapped, kek, { name: 'AES-GCM', iv }, { name: 'AES-GCM', length: 256 }, extractable, ['encrypt', 'decrypt']);
  } catch {
    throw new WrongSecret();
  }
}

/** Creates a vault. `key` is the non-extractable data key; `header` is safe to store in plaintext. */
export async function createVault(secret, entrada) {
  const draft = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const { header, kek } = await wrapHeader(draft, secret, entrada);
  const key = await crypto.subtle.unwrapKey(
    'raw', fromB64(header.wrappedKey), kek, { name: 'AES-GCM', iv: fromB64(header.wrap.iv) },
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
  return { header, key };
}

/** Returns the non-extractable data key, or throws WrongSecret. */
export const openVault = (header, secret) => unwrap(header, secret, false);

/** Returns a new header that wraps the same data key under `newSecret`. Throws WrongSecret. */
export async function rewrapVault(header, oldSecret, newSecret, entrada) {
  const dataKey = await unwrap(header, oldSecret, true);
  return (await wrapHeader(dataKey, newSecret, entrada)).header;
}

// A value is JSON with each Blob replaced by a placeholder that points into
// the bytes after the JSON: [u32 JSON length][JSON][blob bytes...].
async function pack(value) {
  const blobs = [];
  let at = 0;
  const json = JSON.stringify(value, (_, v) => {
    if (!(v instanceof Blob)) return v;
    blobs.push(v);
    const ref = { [BLOB]: { at, size: v.size, type: v.type } };
    at += v.size;
    return ref;
  });
  const head = enc.encode(json);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, head.length);
  return new Blob([len, head, ...blobs]).arrayBuffer();
}

function unpack(buf) {
  const len = new DataView(buf, 0, 4).getUint32(0);
  const body = 4 + len;
  return JSON.parse(dec.decode(new Uint8Array(buf, 4, len)), (_, v) => {
    const ref = v?.[BLOB];
    return ref ? new Blob([buf.slice(body + ref.at, body + ref.at + ref.size)], { type: ref.type }) : v;
  });
}

/**
 * Encrypts any structured value (objects, arrays, strings, Blobs) with a fresh IV.
 * `aad` binds the ciphertext to where it is stored, so it cannot be moved elsewhere.
 */
export async function seal(key, value, aad) {
  const iv = random(IV_BYTES);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, await pack(value));
  return new Blob([iv, ct]);
}

/** Decrypts a sealed Blob. Rejects with OperationError if the key, the AAD or the bytes do not match. */
export async function unseal(key, blob, aad) {
  const buf = await blob.arrayBuffer();
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf.slice(0, IV_BYTES), additionalData: enc.encode(aad) }, key, buf.slice(IV_BYTES)
  );
  return unpack(plain);
}
