import * as db from '../db.js';
import { GENERATORS } from '../documents.js';
import { issues } from '../rules.js';
import { esc, uid, sha256Hex } from '../util.js';
import { DOCS, findDocRefs, inspectPdf, matchRef, motivoRecusa, pdfBaseName, shortHash } from '../sign.js';
import { refOf, withRef } from '../docref.js';
import { LEGAL_CONFIG } from '../legal-config.js';
import { NO_SIGNATURE, STATUS, quandoImportado, signPanel } from './signpanel.js';
import { rerender } from '../router.js';
import { store, photoUrls } from '../state.js';
import { $print, ico, motivo, pendencias, toast } from '../ui.js';

export function docsView(root) {
  const v = store.current;
  const kind = DOCS[store.view.which] ? store.view.which : null;
  const kinds = kind ? [kind] : [...(v.laudos ?? []), ...(v.fotos?.length ? ['fotos'] : [])];
  const erros = issues(v, store.perfil).filter((i) => i.nivel === 'erro');
  if (kind) document.title = pdfBaseName(kind, v);
  const canShare = Boolean(navigator.share);
  root.innerHTML = `
    <header class="sticky-head">
      <div class="topbar">
        <a class="icon-btn" href="#/v/${esc(v.id)}/${kind ? 'doc/all' : 'revisao'}" aria-label="Voltar">${ico('back')}</a>
        <div class="grow"><div class="eyebrow">${kind ? 'Documento' : 'Documentos'}</div><div class="title">${kind ? esc(DOCS[kind].titulo) : 'Emitir e assinar'}</div></div>
      </div>
    </header>
    ${erros.length ? `<div class="notice danger page-notice">${ico('alert')} <span>Atenção: ${pendencias(erros.length)} — ${erros.map((i) => esc(i.label)).join('; ')}. <a href="#/v/${esc(v.id)}/revisao" class="u-line">Revisar</a></span></div>` : ''}
    <main class="page compact-bottom">${kind ? signPanel(kind, v, stateOf(kind), refOf(store.docHashes.get(kind))) : docList(kinds, v)}</main>
    <footer class="bottombar">
      ${canShare ? `<button type="button" class="btn" data-act="share">${ico('share')} Compartilhar</button>` : ''}
      <button type="button" class="btn primary" data-act="print">${ico('print')} ${kind ? 'Gerar PDF / Imprimir' : 'Imprimir tudo'}</button>
    </footer>`;
  $print.innerHTML = kinds
    .map((k) => withRef(GENERATORS[k](v, store.perfil, { photoUrl: (id) => photoUrls.get(id) }), refOf(store.docHashes.get(k))))
    .join('');
  root.addEventListener('click', onAction);
  root.addEventListener('change', (e) => 'pdfAssinado' in e.target.dataset && importarAssinado(e.target, kind));
}

async function shareCurrentDoc() {
  if (!navigator.share) return;
  try {
    await navigator.share({ title: document.title, text: `Laudo gerado em ${document.title}` });
  } catch { /* user cancelled */ }
}

const stateOf = (kind) => store.docState.get(kind) ?? NO_SIGNATURE;

function docList(kinds, v) {
  return `
    <p class="muted mt-0">Gere um PDF por documento, assine-o com sua conta gov.br ou certificado ICP-Brasil e importe o arquivo assinado.</p>
    <ul class="cards">${kinds
      .map((k) => {
        const { state, latest } = stateOf(k);
        return `<li class="card"><a href="#/v/${esc(v.id)}/doc/${esc(k)}">
          <div class="card-top">${STATUS[state]}${latest ? `<span class="muted">${quandoImportado(latest)}</span>` : ''}</div>
          <div class="card-title">${esc(DOCS[k].titulo)}</div>
          <div class="muted small">${esc(pdfBaseName(k, v))}.pdf</div></a></li>`;
      })
      .join('')}</ul>
    <p class="muted small">“Imprimir tudo” imprime os documentos juntos, para papel. Para protocolar no Portal Cidadão Bragantino, recomendamos um PDF por documento${LEGAL_CONFIG.portalMaxMb ? ` (até ${LEGAL_CONFIG.portalMaxMb} MB cada)` : ''}.</p>`;
}

async function importarAssinado(input, kind) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const inspection = inspectPdf(bytes);
  const recusa = motivoRecusa(inspection, kind);
  if (recusa) return toast(recusa);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const sha256 = await sha256Hex(blob);
  if (store.assinados.some((r) => r.kind === kind && r.sha256 === sha256)) return toast('Este PDF assinado já foi importado.');
  const hash = store.docHashes.get(kind);
  const { match, docRef } = matchRef(await findDocRefs(bytes), refOf(hash));
  const rec = {
    id: uid(), vistoriaId: store.current.id, kind, file: blob, nome: file.name, sha256,
    signatures: inspection.signatures, sourceHash: hash, docRef, match, importedAt: Date.now(),
  };
  try {
    await db.putAssinado(rec);
  } catch (err) {
    return toast(`Não foi possível guardar o PDF: ${motivo(err)}.`);
  }
  store.assinados.push(rec);
  toast({
    confere: `PDF assinado guardado. Ele confere com este documento (referência ${docRef}).`,
    diverge: `Atenção: o PDF foi guardado, mas NÃO é deste documento atual. Ele traz a referência ${docRef}; o documento atual é ${refOf(hash)}. Gere o PDF atual, assine e importe.`,
    'sem-referencia': `PDF assinado guardado (SHA-256 ${shortHash(sha256)}), mas a referência do documento não foi encontrada nele. Confira se o PDF tem o conteúdo atual.`,
  }[match], { duration: match === 'confere' ? 6000 : 15000 });
  rerender();
}

function baixarAssinado({ dataset: { id } }) {
  const rec = store.assinados.find((r) => r.id === id);
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(rec.file), download: rec.nome });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

const ACTIONS = {
  print: () => print(),
  share: () => shareCurrentDoc(),
  'baixar-assinado': (btn) => baixarAssinado(btn),
};

function onAction(e) {
  const t = e.target.closest('[data-act]');
  if (t) ACTIONS[t.dataset.act]?.(t);
}
