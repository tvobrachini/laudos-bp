export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);

export function set(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => {
    if (o[k] != null && typeof o[k] !== 'object') throw new Error(`set(${path}): "${k}" is not an object`);
    return (o[k] ??= {});
  }, obj);
  target[last] = value;
}

export const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * Parses a number typed by hand. Users type both "2,80" and "2.80".
 *   "2,80" -> 2.8   "1.234,5" -> 1234.5   "2.80" -> 2.8   "1.234.567" -> 1234567
 * "1.500" is ambiguous (1500 in pt-BR, 1.5 elsewhere) and returns NaN, so the
 * field asks for "1500" or "1,5". Returns null for empty input.
 */
export function parseDecimal(raw) {
  const s = String(raw ?? '').trim().replace(/\s/g, '');
  if (s === '') return null;
  let normalized;
  if (s.includes(',')) normalized = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1) normalized = s.replace(/\./g, '');
  else if (/^-?\d{1,3}\.\d{3}$/.test(s)) return NaN;
  else normalized = s;
  return /^-?\d*\.?\d+$/.test(normalized) ? Number(normalized) : NaN;
}

export function localISODate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addYears(iso, years) {
  const [y, m, d] = iso.split('-').map(Number);
  const lastDayOfMonth = new Date(y + years, m, 0).getDate();
  return localISODate(new Date(y + years, m - 1, Math.min(d, lastDayOfMonth)));
}

export const dataHora = (ms) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const uid = () => crypto.randomUUID();

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function sha256Hex(blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
