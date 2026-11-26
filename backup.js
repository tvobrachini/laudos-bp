import { LAUDOS, STEPS } from './schema.js';
import { ISO_DATE_RE, UUID_RE, get, set } from './util.js';
import { seal, unseal, createVault, openVault, WrongSecret } from './crypto.js';
import { migrateVistoria, RECORD_VERSION } from './migrate.js';
import { DOCS, inspectPdf } from './sign.js';
import { parseChecklist } from './nbr9050.js';
import { parseAchados } from './achados.js';

const FORMAT = 'laudos-bp-backup';
const VERSION = 2;
const ENCRYPTED_VERSION = 3;
const NEWLINE = 0x0a;
const SHA_RE = /^[0-9a-f]{64}$/;
const IMAGE_DATA_URL_RE = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;
const PDF_DATA_URL_RE = /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/;
const DOC_REF_RE = /^LBP-[0-9A-F]{12}$/;
const MATCHES = ['confere', 'diverge', 'sem-referencia'];

const blobToDataURL = async (blob) =>
  `data:${blob.type || 'image/jpeg'};base64,${bytesToBase64(await blob.arrayBuffer())}`;

// btoa in chunks, so large photos do not overflow the argument limit.
function bytesToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const dataURLToBytes = (url) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const dataURLToBlob = (url) => new Blob([dataURLToBytes(url)], { type: url.slice(5, url.indexOf(';')) });

export async function toBackup(perfil, vistorias, fotos, assinados = []) {
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    perfil,
    vistorias,
    fotos: await Promise.all(
      fotos.map(async (f) => ({ id: f.id, vistoriaId: f.vistoriaId, original: await blobToDataURL(f.original), display: await blobToDataURL(f.display) }))
    ),
    assinados: await Promise.all(
      assinados.map(async ({ id, vistoriaId, kind, nome, sha256, sourceHash, docRef, match, importedAt, file }) =>
        ({ id, vistoriaId, kind, nome, sha256, sourceHash, docRef, match, importedAt, file: await blobToDataURL(file) }))
    ),
  });
}

class BackupError extends Error {}
const fail = (msg) => { throw new BackupError(msg); };

// Encrypted backup file: one line of JSON describing the encryption, a
// newline, then the sealed v2 backup text. The header line is the AAD, so
// editing it breaks decryption. A v2 file is one line of JSON with no newline.
//
// Each export gets a fresh data key wrapped under a backup passphrase
// (`segredo: 'frase-backup'`), never the device PIN: the file leaves the phone
// (WhatsApp, Drive), where a 6-digit PIN falls to an offline search in minutes.
// Files exported before carry the device vault header and open with the PIN
// of that time; decryptBackup reads both, since both are a vault header.

/** Encrypts the text from toBackup under a new key wrapped by `passphrase`. */
export async function encryptBackup(text, passphrase) {
  const { header, key } = await createVault(passphrase, 'senha');
  const head = JSON.stringify({
    format: FORMAT,
    version: ENCRYPTED_VERSION,
    exportedAt: new Date().toISOString(),
    segredo: 'frase-backup',
    vault: header,
    cipher: { name: 'AES-GCM', layout: 'iv(12) || ciphertext || tag(16)' },
  });
  return new Blob([head, '\n', await seal(key, text, head)], { type: 'application/octet-stream' });
}

/** Whether a backup was sealed under a backup passphrase or (older files) the device PIN or passphrase. */
export const backupSecretKind = (buf) => (splitEncrypted(buf)?.head.segredo === 'frase-backup' ? 'frase-backup' : 'aparelho');

const MIN_FRASE = 10;

/**
 * Strength of a backup passphrase: a rough entropy estimate from length and
 * character classes, or from the word count for a phrase of words. `ok` needs
 * MIN_FRASE characters and an estimate above a 10-digit number's.
 */
export function forcaFraseSenha(s) {
  const pool = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].reduce((n, re, i) => n + (re.test(s) ? [26, 26, 10, 33][i] : 0), 0);
  const distinct = new Set(s).size;
  const words = s.trim().split(/\s+/).filter((w) => w.length >= 3).length;
  const bits = Math.max(Math.min(s.length, distinct * 2) * Math.log2(pool || 1), words >= 3 ? words * 11 : 0);
  if (s.length < MIN_FRASE) return { ok: false, nivel: 'fraca', dica: `Use pelo menos ${MIN_FRASE} caracteres. Ex.: três ou quatro palavras que só você conheça.` };
  if (bits < 40) return { ok: false, nivel: 'fraca', dica: 'Fraca demais: misture letras e números ou use três ou mais palavras.' };
  if (bits < 70) return { ok: true, nivel: 'razoável', dica: 'Razoável. Uma palavra a mais deixa o backup bem mais seguro.' };
  return { ok: true, nivel: 'forte', dica: 'Forte. Guarde esta frase-senha: sem ela o backup não abre.' };
}

function splitEncrypted(buf) {
  const bytes = new Uint8Array(buf);
  const nl = bytes.indexOf(NEWLINE);
  if (nl < 0) return null;
  const line = new TextDecoder().decode(bytes.subarray(0, nl));
  let head;
  try { head = JSON.parse(line); } catch { return null; }
  if (head?.format !== FORMAT || head.version !== ENCRYPTED_VERSION) return null;
  return { line, head, body: bytes.subarray(nl + 1) };
}

export const isEncryptedBackup = (buf) => splitEncrypted(buf) !== null;

/** Returns the backup text for parseBackup. Throws BackupError on a wrong secret or a damaged file. */
export async function decryptBackup(buf, secret) {
  const file = splitEncrypted(buf) ?? fail('O arquivo não é um backup criptografado do Laudos BP.');
  let key;
  try {
    key = await openVault(file.head.vault, secret);
  } catch (err) {
    fail(err instanceof WrongSecret ? 'Frase-senha do backup (ou PIN, em backups antigos) incorreta.' : 'Backup criptografado com cabeçalho inválido.');
  }
  try {
    return await unseal(key, new Blob([file.body]), file.line);
  } catch {
    fail('Backup corrompido ou alterado: não foi possível decifrar.');
  }
}

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { fail('O arquivo não é um backup válido (JSON ilegível).'); }
  if (data?.format !== FORMAT || data.version !== VERSION) fail('Arquivo não é um backup do Laudos BP (versão 2).');
  if (!Array.isArray(data.vistorias) || !Array.isArray(data.fotos)) fail('Backup incompleto: faltam vistorias ou fotos.');

  const vistorias = data.vistorias.map((v, i) => parseVistoria(migrateVistoria(v), `Vistoria ${i + 1}`));
  const vistoriaIds = new Set(vistorias.map((v) => v.id));

  const fotos = data.fotos.map((f, i) => {
    if (!UUID_RE.test(f?.id ?? '') || !vistoriaIds.has(f.vistoriaId)) fail(`Foto ${i + 1}: identificador inválido.`);
    if (!IMAGE_DATA_URL_RE.test(f.original ?? '') || !IMAGE_DATA_URL_RE.test(f.display ?? '')) fail(`Foto ${i + 1}: imagem inválida.`);
    return { id: f.id, vistoriaId: f.vistoriaId, original: dataURLToBlob(f.original), display: dataURLToBlob(f.display) };
  });

  const assinados = (data.assinados ?? []).map((r, i) => parseAssinado(r, `PDF assinado ${i + 1}`, vistoriaIds));

  const perfil = data.perfil && typeof data.perfil === 'object'
    ? {
        nome: String(data.perfil.nome ?? ''),
        qualificacao: String(data.perfil.qualificacao ?? ''),
        crea: String(data.perfil.crea ?? ''),
        ...(Number.isFinite(data.perfil.ultimoBackup) && { ultimoBackup: data.perfil.ultimoBackup }),
      }
    : null;
  return { perfil, vistorias, fotos, assinados };
}

const FIELD_OK = {
  text: (x) => typeof x === 'string',
  textarea: (x) => typeof x === 'string',
  tel: (x) => typeof x === 'string',
  date: (x) => typeof x === 'string' && ISO_DATE_RE.test(x),
  number: (x) => Number.isFinite(x),
  choice: (x, f) => f.options.includes(x),
  multi: (x, f) => Array.isArray(x) && x.every((o) => f.options.includes(o)),
};
const FIELDS = STEPS.flatMap((s) => s.fields).filter((f) => f.path && f.path !== 'laudos');
const STEP_KEYS = new Set(STEPS.map((s) => s.key));
const FIELD_PATHS = new Set(FIELDS.map((f) => f.path));
const finite = (x) => x === undefined || Number.isFinite(x);

/** Rebuilds a record from the schema's fields only; unknown keys are dropped. */
function parseVistoria(raw, where) {
  if (typeof raw !== 'object' || raw === null || !UUID_RE.test(raw.id ?? '')) fail(`${where}: identificador inválido.`);
  if (!Array.isArray(raw.laudos) || !raw.laudos.every((l) => l in LAUDOS)) fail(`${where}: lista de documentos inválida.`);
  const visited = raw.visited && typeof raw.visited === 'object' && !Array.isArray(raw.visited)
    ? Object.fromEntries(Object.entries(raw.visited).filter(([k, val]) => STEP_KEYS.has(k) && typeof val === 'boolean'))
    : undefined;
  const v = {
    id: raw.id,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    laudos: [...raw.laudos],
    fotos: (raw.fotos ?? []).map((f, j) => parseFotoMeta(f, `${where}, foto ${j + 1}`)),
    ...(visited && { visited }),
    ...(STEP_KEYS.has(raw.lastStep) && { lastStep: raw.lastStep }),
    schemaVersion: RECORD_VERSION,
  };
  const legado = raw.legado && typeof raw.legado === 'object' && !Array.isArray(raw.legado)
    ? Object.fromEntries(Object.entries(raw.legado).filter(([k, val]) => FIELD_PATHS.has(k) && typeof val === 'string'))
    : {};
  if (Object.keys(legado).length) v.legado = legado;
  for (const f of FIELDS) {
    const x = get(raw, f.path);
    if (x == null || x === '') continue;
    if (!FIELD_OK[f.type](x, f)) fail(`${where}: campo “${f.label}” inválido.`);
    set(v, f.path, x);
  }
  // Structured checklist rows and findings validate in their own modules.
  const estruturado = (msg) => fail(`${where}: ${msg}`);
  const checklist = parseChecklist(raw.acc?.checklist, estruturado);
  if (checklist) set(v, 'acc.checklist', checklist);
  const achados = parseAchados(raw.sis?.achados, estruturado);
  if (achados) set(v, 'sis.achados', achados);
  return v;
}

function parseAssinado(r, where, vistoriaIds) {
  const ok =
    UUID_RE.test(r?.id ?? '') && vistoriaIds.has(r.vistoriaId) && Object.hasOwn(DOCS, r.kind) && typeof r.nome === 'string' &&
    SHA_RE.test(r.sha256 ?? '') && Number.isFinite(r.importedAt) && PDF_DATA_URL_RE.test(r.file ?? '') &&
    (r.sourceHash === undefined || SHA_RE.test(r.sourceHash)) && (r.docRef == null || DOC_REF_RE.test(r.docRef)) &&
    (r.match === undefined || MATCHES.includes(r.match));
  if (!ok) fail(`${where}: registro inválido.`);
  const bytes = dataURLToBytes(r.file);
  const file = new Blob([bytes], { type: 'application/pdf' });
  const { id, vistoriaId, kind, nome, sha256, sourceHash, docRef, match, importedAt } = r;
  return { id, vistoriaId, kind, file, nome, sha256, signatures: inspectPdf(bytes).signatures, sourceHash, docRef: docRef ?? null, match, importedAt };
}

function parseFotoMeta(f, where) {
  const ok =
    UUID_RE.test(f?.id ?? '') && SHA_RE.test(f.sha256 ?? '') && Number.isFinite(f.takenAt) &&
    typeof f.tag === 'string' && typeof f.ambiente === 'string' && ['camera', 'galeria', undefined].includes(f.origem) &&
    (f.legenda === undefined || typeof f.legenda === 'string') && finite(f.lat) && finite(f.lng) && finite(f.accuracy);
  if (!ok) fail(`${where}: metadados inválidos.`);
  const { id, tag, ambiente, legenda, origem, takenAt, sha256, lat, lng, accuracy } = f;
  return { id, tag, ambiente, legenda, origem, takenAt, sha256, ...(lat !== undefined && { lat, lng, accuracy }) };
}

export { BackupError };
