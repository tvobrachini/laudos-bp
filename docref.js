// A short reference printed at the end of each generated document. It is the
// start of the SHA-256 of the document's own HTML (with photo ids in place of
// blob URLs), so it changes with any edit that changes the document. When a
// signed PDF is imported, the reference found inside it shows which version
// of which document was actually signed.
import { GENERATORS } from './documents.js';

const enc = new TextEncoder();

/** Full SHA-256 hex of the document `kind` as generated now. */
export async function docHash(kind, v, perfil) {
  const html = GENERATORS[kind](v, perfil, { photoUrl: (id) => id });
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(html));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Uppercase hex: no font has ligatures for these glyphs, so the PDF keeps one glyph per character.
export const refOf = (hash) => `LBP-${hash.slice(0, 12).toUpperCase()}`;
export const REF_RE = /LBP-[0-9A-F]{12}/g;

/** Appends the reference line inside the document's last section. */
export function withRef(html, ref) {
  const end = html.lastIndexOf('</section>');
  if (end < 0) return html;
  return `${html.slice(0, end)}<p class="doc-ref">Referência deste documento: ${ref}</p>${html.slice(end)}`;
}
