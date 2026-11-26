// Versioned migration of inspection records saved by older versions of the app.
// It runs on every record read from IndexedDB and from a backup, so old data
// always opens. A value that no longer fits the schema is never dropped: it
// moves to `legado[path]`, which the step screen and the Revisão show.
import { STEPS, appliesTo } from './schema.js';
import { ZONAS } from './zoning.js';
import { get, set } from './util.js';

/**
 * 1: free-text `ident.zoneamento` and `conc.tensao`.
 * 2: both are choices; a value outside the options lives in `legado`.
 */
export const RECORD_VERSION = 2;

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[\s\-–—_.]+/g, ' ').trim();

/** Maps old free text to a zone key only when the text names exactly one zone. */
export function zonaFromText(text) {
  const t = norm(text);
  const code = t.match(/^(ZDU|ZDE) ?(\d)\b/) ?? t.match(/^(ZEU|MZR)\b/);
  if (code) {
    const key = code[2] ? `${code[1]} ${code[2]}` : code[1];
    return key in ZONAS ? key : null;
  }
  return Object.keys(ZONAS).find((k) => t.startsWith(norm(ZONAS[k].nome))) ?? null;
}

/** "127/220", "220-127 V" and the like map to a system; a single voltage ("220 V") is ambiguous. */
export function tensaoFromText(text) {
  if (norm(text) === 'OUTRO') return 'Outro';
  const nums = new Set(String(text).match(/\d+/g) ?? []);
  if (nums.size !== 2) return null;
  if (nums.has('127') && nums.has('220')) return '127/220 V';
  if (nums.has('220') && nums.has('380')) return '220/380 V';
  return null;
}

const MAPPERS = { 'ident.zoneamento': zonaFromText, 'conc.tensao': tensaoFromText };

const OPTION_FIELDS = STEPS.flatMap((s) => s.fields.map((f) => ({ ...f, step: s.key, stepFor: s.for })))
  .filter((f) => f.path && f.path !== 'laudos' && (f.type === 'choice' || f.type === 'multi'));

/** Returns `raw` brought to RECORD_VERSION. Records already current are returned as is. */
export function migrateVistoria(raw) {
  if (typeof raw !== 'object' || raw === null || raw.schemaVersion === RECORD_VERSION) return raw;
  const v = structuredClone(raw);
  const legado = { ...(v.legado ?? {}) };
  for (const f of OPTION_FIELDS) {
    const x = get(v, f.path);
    if (x === undefined || x === null || x === '') continue;
    if (f.type === 'choice') {
      if (f.options.includes(x)) continue;
      const mapped = typeof x === 'string' ? MAPPERS[f.path]?.(x) : null;
      if (!mapped) legado[f.path] = String(x);
      set(v, f.path, mapped ?? '');
    } else if (Array.isArray(x)) {
      const unknown = x.filter((o) => !f.options.includes(o));
      if (!unknown.length) continue;
      legado[f.path] = unknown.map(String).join('; ');
      set(v, f.path, x.filter((o) => f.options.includes(o)));
    }
  }
  v.schemaVersion = RECORD_VERSION;
  if (Object.keys(legado).length) v.legado = legado;
  return v;
}

/** Fields whose old value is kept in `legado`, with the step that shows them. */
export const legacyFields = (v) =>
  OPTION_FIELDS.filter((f) => typeof v.legado?.[f.path] === 'string').map((f) => ({ ...f, legado: v.legado[f.path] }));

/** Revisão alerts, one per legacy value, linking to the field. */
export const legacyIssues = (v) =>
  legacyFields(v).filter((f) => appliesTo(f, v.laudos ?? []) && appliesTo({ for: f.stepFor }, v.laudos ?? [])).map((f) => ({
    step: f.step, path: f.path, nivel: 'alerta',
    label: `${f.label}: valor de uma versão anterior (“${f.legado}”) não está entre as opções — escolha uma`,
  }));
