import { esc } from './util.js';
import { DOCS, signatureState } from './sign.js';
import { docHash } from './docref.js';
import { store } from './state.js';
import { ico, toast } from './ui.js';

/** Recomputes each document's hash and the state of its signed PDFs. */
export async function refreshDocState({ announce = false } = {}) {
  const before = store.docState;
  store.docState = new Map();
  store.docHashes = new Map();
  for (const kind of Object.keys(DOCS)) {
    const hash = await docHash(kind, store.current, store.perfil);
    store.docHashes.set(kind, hash);
    const versions = store.assinados.filter((r) => r.kind === kind);
    if (versions.length) store.docState.set(kind, { ...signatureState(versions, hash), versions });
  }
  const lost = [...store.docState].filter(([k, s]) => s.state === 'substituido' && before.get(k)?.state === 'assinado').map(([k]) => DOCS[k].titulo);
  if (!announce || !lost.length) return;
  toast(`${lost.join(', ')}: esta edição gerou nova versão. O PDF assinado continua guardado, marcado como substituído. Gere, assine e importe a nova versão.`);
  const banner = document.getElementById('sign-banner');
  if (banner) banner.innerHTML = signBanner();
}

export const signedKinds = () => [...store.docState].filter(([, s]) => s.state === 'assinado').map(([k]) => k);

export function signBanner() {
  const kinds = signedKinds();
  return kinds.length
    ? `<div class="notice">${ico('lock')} <span>Assinado: ${kinds.map((k) => esc(DOCS[k].titulo)).join(', ')}. Edições nos campos com cadeado geram nova versão; o PDF assinado continua guardado.</span></div>`
    : '';
}
