// Pure HTML for the signing status of one document. No DOM or store access, so
// tests render every state under Node.
import { esc, dataHora } from '../util.js';
import { ASSINADOR_URL, VALIDADOR_URL, pdfBaseName, shortHash } from '../sign.js';

export const STATUS = {
  'nao-assinado': '<span class="badge">Não assinado</span>',
  assinado: '<span class="badge ok">Assinado</span>',
  naoVerificado: '<span class="badge warn">Assinado, não verificado</span>',
  substituido: '<span class="badge warn">Substituído</span>',
  diverge: '<span class="badge bad">PDF não confere</span>',
};

export const NO_SIGNATURE = { state: 'nao-assinado', latest: null, verificado: false, versions: [] };

export const quandoImportado = (r) => dataHora(r.importedAt);

// One renderer per state, so a state only reads the fields it has: an
// unsigned document has no `latest`.
const STATUS_TEXT = {
  'nao-assinado': () => `${STATUS['nao-assinado']}<p>Este documento ainda não tem PDF assinado importado.</p>`,
  assinado: (latest, sig, verificado) => `${verificado ? STATUS.assinado : STATUS.naoVerificado} <b>Assinado — edições geram nova versão.</b>
      <p>Importado em ${quandoImportado(latest)} · SHA-256 <code title="${esc(latest.sha256)}">${esc(shortHash(latest.sha256))}</code></p>
      ${verificado
        ? `<p>O PDF assinado traz a referência <code>${esc(latest.docRef)}</code>, a mesma do documento atual.</p>`
        : '<p class="warn-text">Não verificado: a referência do documento não foi encontrada no PDF. O app considerou assinada a versão que existia na importação. Confira se o PDF tem o conteúdo atual.</p>'}
      ${sig && !sig.coversWholeFile ? '<p class="warn-text">O arquivo recebeu alterações depois da última assinatura. Confira no validador.</p>' : ''}`,
  diverge: (latest, sig, verificado, ref) => `${STATUS.diverge} <b>O PDF importado não é deste documento atual.</b>
      <p class="bad-text">O PDF traz a referência <code>${esc(latest.docRef)}</code>; este documento, como está agora, tem a referência <code>${esc(ref)}</code>. Ele foi gerado de outra versão ou de outra vistoria. Gere o PDF atual, assine e importe.</p>`,
  substituido: (latest) => `${STATUS.substituido} <b>O documento mudou depois da assinatura.</b>
      <p>A versão assinada em ${quandoImportado(latest)} (SHA-256 <code>${esc(shortHash(latest.sha256))}</code>) não corresponde mais ao documento atual. Gere o PDF, assine e importe a nova versão.</p>`,
};

/** `doc` is a docState entry: { state, latest, versions }. */
export function signPanel(kind, v, doc = NO_SIGNATURE, ref = '') {
  const { state, latest, verificado, versions } = doc;
  const sig = latest?.signatures.at(-1);
  const status = STATUS_TEXT[state](latest, sig, verificado, ref);
  return `
    <section class="sign-card">
      <div class="sign-status">${status}</div>
      <details class="sign-steps" ${state === 'assinado' ? '' : 'open'}>
        <summary>Como assinar este documento</summary>
        <ol>
          <li>Toque em <b>Gerar PDF / Imprimir</b>. No Android, escolha “Salvar como PDF”. No iPhone, toque em Compartilhar e “Salvar em Arquivos”. Nome sugerido: <code>${esc(pdfBaseName(kind, v))}.pdf</code>.</li>
          <li>Abra o <a href="${ASSINADOR_URL}" target="_blank" rel="noopener">Assinador gov.br (assinador.iti.br)</a>, entre com sua conta gov.br prata ou ouro, envie o PDF, posicione a assinatura e baixe o arquivo assinado.</li>
          <li>Alternativa: com certificado ICP-Brasil (e-CPF A1 ou A3), assine o PDF em PAdES (Assinador SERPRO ou Adobe Acrobat) — aceito por lei em qualquer órgão público (Lei 14.063/2020, art. 5º, § 1º, III).</li>
          <li>Toque em <b>Importar PDF assinado</b> e escolha o arquivo baixado.</li>
          <li>Antes de protocolar na Prefeitura, confira a assinatura no <a href="${VALIDADOR_URL}" target="_blank" rel="noopener">Validador do ITI (validar.iti.gov.br)</a>.</li>
        </ol>
      </details>
      <div class="doc-buttons">
        <label class="btn ${state === 'assinado' ? '' : 'primary'} block">Importar PDF assinado<input type="file" accept="application/pdf,.pdf" data-pdf-assinado hidden></label>
        ${latest ? `<a class="btn block" href="${VALIDADOR_URL}" target="_blank" rel="noopener">Verificar em validar.iti.gov.br</a>` : ''}
      </div>
      ${versions.length ? `<h3 class="field-heading">PDFs assinados</h3><ul class="versions">${versions
        .toSorted((a, b) => b.importedAt - a.importedAt)
        .map((r) => `<li><div class="grow">${r === latest ? { assinado: 'Atual', substituido: 'Substituído', diverge: 'Não confere' }[state] : 'Versão anterior'} · ${quandoImportado(r)}<br>
          <code class="small" title="${esc(r.sha256)}">SHA-256 ${esc(r.sha256)}</code></div>
          <button type="button" class="btn small" data-act="baixar-assinado" data-id="${esc(r.id)}">Baixar</button></li>`)
        .join('')}</ul>` : ''}
    </section>`;
}
