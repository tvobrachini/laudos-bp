// Sign-and-reimport flow. The app cannot sign: only public bodies may call the
// gov.br signing API (Lei 14.063/2020). The engineer saves each document as a
// PDF, signs it at assinador.iti.br or with an ICP-Brasil signer, and imports
// the signed file here. This module only checks that the file is a PDF that
// carries a signature; it does not validate certificates (validar.iti.gov.br does).
import { LAUDOS } from './schema.js';
import { REF_RE, refOf } from './docref.js';

export const ASSINADOR_URL = 'https://assinador.iti.br';
export const VALIDADOR_URL = 'https://validar.iti.gov.br';

/** Each signable document: its file-name prefix and its label. */
export const DOCS = {
  estabilidade: { prefixo: 'Laudo-Estabilidade', titulo: LAUDOS.estabilidade },
  acessibilidade: { prefixo: 'Laudo-Acessibilidade', titulo: LAUDOS.acessibilidade },
  declaracao: { prefixo: 'Declaracao-Acessibilidade', titulo: LAUDOS.declaracao },
  fotos: { prefixo: 'Relatorio-Fotografico', titulo: 'Relatório fotográfico' },
};

const slug = (s) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** "Laudo-Estabilidade_Padaria-Sao-Joao-Ltda_2026-11-25", without the extension. */
export function pdfBaseName(kind, v) {
  const quem = slug(v.ident?.razaoSocial) || slug(v.ident?.proprietario) || 'sem-identificacao';
  return [DOCS[kind].prefixo, quem, v.vistoria?.data || 'sem-data'].join('_');
}

// windows-1252 decodes each byte to one UTF-16 unit, so string offsets are byte offsets.
const latin1 = (bytes) => new TextDecoder('latin1').decode(bytes);

/**
 * Reads the signature dictionaries of a PDF. A signature counts only when:
 * - its /ByteRange [a b c d] starts at 0 and leaves out exactly one hex
 *   string, the /Contents value;
 * - /Contents starts with a DER SEQUENCE (30 8x), as a CMS/PKCS#7 signature
 *   does, which also excludes the all-zero placeholder of an unsigned field;
 * - the dictionary is an indirect object ("N G obj" opening a line, so not a
 *   comment) with a /Filter, which ISO 32000-1 requires of a signature.
 * This is a structural check; certificates are validated at validar.iti.gov.br.
 * coversWholeFile is false when bytes were appended after the signature.
 */
export function inspectPdf(bytes) {
  const text = latin1(bytes);
  // The header may follow up to 1 KB of junk (ISO 32000-1, annex H).
  if (!/%PDF-\d\.\d/.test(text.slice(0, 1024))) return { pdf: false, signatures: [], kind: null };
  const signatures = [];
  for (const m of text.matchAll(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/g)) {
    const [a, b, c, d] = m.slice(1, 5).map(Number);
    if (a !== 0 || b >= c || c + d > bytes.length) continue;
    const contents = text.slice(b, c);
    if (!/^<[0-9A-Fa-f\s]+>$/.test(contents) || !/^30(8[0-4])/i.test(contents.slice(1).replace(/\s/g, ''))) continue;
    const dict = enclosingObject(text, m.index, c);
    if (!dict || !/\/Filter\s*\//.test(dict)) continue;
    signatures.push({
      subFilter: dict.match(/\/SubFilter\s*\/([A-Za-z0-9.]+)/)?.[1] ?? null,
      byteRange: [a, b, c, d],
      coversWholeFile: c + d === bytes.length || /^\s*$/.test(text.slice(c + d)),
    });
  }
  return { pdf: true, signatures, kind: kindFromTitle(text) };
}

/** The text of the indirect object around `at`, or null when `at` is not inside one. */
function enclosingObject(text, at, after) {
  const obj = text.lastIndexOf(' obj', at);
  if (obj < 0 || text.slice(obj, at).includes('endobj')) return null;
  const lineStart = Math.max(text.lastIndexOf('\n', obj), text.lastIndexOf('\r', obj)) + 1;
  if (!/^(?:\s*endobj\s+)?\d+\s+\d+$/.test(text.slice(lineStart, obj))) return null;
  const end = text.indexOf('endobj', after);
  return end < 0 ? null : text.slice(obj, end);
}

// The browser writes document.title, which docsView sets to pdfBaseName, into the
// PDF's /Title. Signers append to the file, so the original title survives.
function kindFromTitle(text) {
  for (const [, title] of text.matchAll(/\/Title\s*\(([^)]*)\)/g)) {
    const kind = Object.keys(DOCS).find((k) => title.startsWith(`${DOCS[k].prefixo}_`));
    if (kind) return kind;
  }
  return null;
}

// ---------- document reference inside a PDF ----------
// Browsers print text as glyph ids in Flate-compressed content streams, so the
// reference is not in the raw bytes. Each font's ToUnicode CMap maps glyph ids
// back to text. This reads every Flate stream, decodes the hex strings of each
// content stream with every CMap in the file, and searches the result. It is a
// search, not a layout engine: it only needs the reference's characters in order.

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return latin1(new Uint8Array(await new Response(stream).arrayBuffer()));
}

function* streams(bytes, text) {
  for (const m of text.matchAll(/stream\r?\n/g)) {
    if (text.slice(m.index - 3, m.index) === 'end') continue;
    const dict = text.slice(text.lastIndexOf(' obj', m.index), m.index);
    if (!dict.includes('/FlateDecode') || /\/Subtype\s*\/Image|\/Length[123]\b/.test(dict)) continue;
    const start = m.index + m[0].length;
    const len = dict.match(/\/Length\s+(\d+)(?!\s+\d+\s+R)/);
    const end = len ? start + Number(len[1]) : text.indexOf('endstream', start);
    yield bytes.subarray(start, end);
  }
}

const utf16 = (hex) => String.fromCharCode(...(hex.match(/.{4}/g) ?? []).map((h) => parseInt(h, 16)));
const hexCode = (n, width) => n.toString(16).toUpperCase().padStart(width, '0');

function parseCMap(src) {
  const map = new Map();
  for (const [, body] of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, code, uni] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(code.toUpperCase(), utf16(uni));
  for (const [, body] of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const [, lo, hi, dst] of body.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g)) {
      const [a, b, width] = [parseInt(lo, 16), parseInt(hi, 16), lo.length];
      if (b < a || b - a > 0xffff) continue;
      if (dst.startsWith('[')) {
        [...dst.matchAll(/<([0-9A-Fa-f]+)>/g)].forEach(([, uni], i) => map.set(hexCode(a + i, width), utf16(uni)));
      } else {
        const base = utf16(dst.slice(1, -1));
        for (let c = a; c <= b; c++) map.set(hexCode(c, width), base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + c - a));
      }
    }
  return map;
}

function decodeWith(cmap, hexStrings) {
  const width = cmap.keys().next().value?.length ?? 4;
  return hexStrings.map((h) => (h.match(new RegExp(`.{${width}}`, 'g')) ?? []).map((c) => cmap.get(c) ?? '').join('')).join('');
}

/** Every document reference (see docref.js) printed in the PDF. */
export async function findDocRefs(bytes) {
  const refRe = REF_RE;
  const text = latin1(bytes);
  const found = new Set(text.match(refRe));
  const cmaps = [];
  const contents = [];
  for (const s of streams(bytes, text)) {
    let out;
    try { out = await inflate(s); } catch { continue; }
    for (const r of out.match(refRe) ?? []) found.add(r);
    if (out.includes('begincmap')) cmaps.push(parseCMap(out));
    else if (/T[jJ]\b/.test(out)) contents.push([...out.matchAll(/<([0-9A-Fa-f\s]+)>/g)].map((m) => m[1].replace(/\s/g, '').toUpperCase()));
  }
  for (const hexStrings of contents)
    for (const cmap of cmaps) for (const r of decodeWith(cmap, hexStrings).match(refRe) ?? []) found.add(r);
  return found;
}

/**
 * How an imported PDF relates to the document as generated now (`currentRef`):
 * 'confere' when the PDF carries this reference, 'diverge' when it carries
 * only other references (another version or another inspection), and
 * 'sem-referencia' when none is found (a PDF made before references, or text
 * the search cannot read).
 */
export function matchRef(refsInPdf, currentRef) {
  if (refsInPdf.has(currentRef)) return { match: 'confere', docRef: currentRef };
  if (refsInPdf.size) return { match: 'diverge', docRef: [...refsInPdf][0] };
  return { match: 'sem-referencia', docRef: null };
}

/**
 * Why a file cannot be stored as the signed version of `kind`, or null.
 * The pt-BR message is shown to the engineer as is.
 */
export function motivoRecusa(inspection, kind) {
  if (!inspection.pdf) return 'O arquivo não é um PDF.';
  if (!inspection.signatures.length)
    return 'Este PDF não tem assinatura digital. Assine em assinador.iti.br (gov.br) ou com seu certificado ICP-Brasil e importe o arquivo assinado.';
  if (inspection.kind && inspection.kind !== kind)
    return `Este PDF é do documento “${DOCS[inspection.kind].titulo}”. Importe-o na tela desse documento.`;
  return null;
}

/**
 * State of one document's signature. `versions` are the stored signed PDFs of
 * this document; the newest one is current. `hash` is docHash of the document
 * as generated now.
 *
 * A PDF that carries a reference is compared with the current reference:
 * 'assinado' when equal, 'substituido' when the document changed after a
 * matching import, 'diverge' when the PDF never matched this document.
 * Without a reference the app can only compare with the document as it was
 * at import time, so `verificado` is false.
 */
export function signatureState(versions, hash) {
  const latest = versions.toSorted((x, y) => y.importedAt - x.importedAt)[0];
  if (!latest) return { state: 'nao-assinado', latest: null, verificado: false };
  if (latest.docRef) {
    const state = latest.docRef === refOf(hash) ? 'assinado' : latest.match === 'confere' ? 'substituido' : 'diverge';
    return { state, latest, verificado: true };
  }
  return { state: latest.sourceHash === hash ? 'assinado' : 'substituido', latest, verificado: false };
}

export const shortHash = (hex) => `${hex.slice(0, 8)}…${hex.slice(-4)}`;
