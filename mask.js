// Input masks and check-digit validators (zero dependencies).
const digits = (s) => String(s ?? '').replace(/\D/g, '');

export function maskCpf(raw) {
  const d = digits(raw).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

// Receita Federal, CNPJ alfanumérico (IN RFB 2.229/2024; manual "Cálculo dos
// dígitos verificadores de CNPJ alfanumérico"): 12 characters [0-9A-Z], then 2
// numeric check digits. Each character counts as its ASCII code minus 48.
const CNPJ_RE = /^[0-9A-Z]{12}\d{2}$/;

/** Up to 14 CNPJ characters: letters uppercased, letters dropped from the check-digit positions. */
function cnpjChars(raw) {
  let d = '';
  for (const c of String(raw ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '')) {
    if (d.length === 14) break;
    if (d.length < 12 || /\d/.test(c)) d += c;
  }
  return d;
}

export function maskCnpj(raw) {
  const d = cnpjChars(raw);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export function maskTel(raw) {
  const d = digits(raw).slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function cpfValido(raw) {
  const d = digits(raw);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (let len = 9; len <= 10; len++) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const dv = ((sum * 10) % 11) % 10;
    if (dv !== Number(d[len])) return false;
  }
  return true;
}

export function cnpjValido(raw) {
  const d = cnpjChars(raw);
  if (!CNPJ_RE.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (weights) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) sum += (d.charCodeAt(i) - 48) * weights[i];
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, ...w1];
  return calc(w1) === Number(d[12]) && calc(w2) === Number(d[13]);
}

const MASKS = { cpf: maskCpf, cnpj: maskCnpj, tel: maskTel };

export const applyMask = (kind, raw) => (MASKS[kind] ? MASKS[kind](raw) : String(raw ?? ''));

/** Non-blocking helper warning on blur when CPF/CNPJ has a typo. */
export function maskWarning(kind, raw) {
  if (kind === 'cpf' && digits(raw) && !cpfValido(raw)) return 'CPF com dígito inválido — confira antes de emitir.';
  if (kind === 'cnpj' && cnpjChars(raw) && !cnpjValido(raw)) return 'CNPJ com dígito inválido — confira antes de emitir.';
  return '';
}
