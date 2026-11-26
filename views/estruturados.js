// Wizard UI for the structured accessibility checklist (nbr9050.js) and the
// estabilidade findings list (achados.js). Field inputs go through step.js's
// renderField, passed in as `field`, so parsing, masks and autosave stay in one place.
import { AREAS, AVISO_FONTES, FONTES, ITENS, ITEM, avaliar, comUnidade, resumoChecklist, statusEfetivo } from '../nbr9050.js';
import { FISSURA, FISSURA_ABERTURA_MM, ORIGENS, PRIORIDADES, PRIORIDADE_LABEL, SISTEMAS_ACHADO, alertasFissura, fotoTag, novoAchado, temFissura } from '../achados.js';
import { photoStrip } from '../photos.js';
import { commit } from '../router.js';
import { scheduleSave } from '../save.js';
import { store } from '../state.js';
import { ico } from '../ui.js';
import { esc } from '../util.js';

// ---------- accessibility checklist ----------

const rowPath = (id, k) => `acc.checklist.${id}.${k}`;
const linhaDe = (v, id) => v.acc?.checklist?.[id] ?? {};
const precisaAcao = (status, l) => status === 'Não' || Boolean(l.acao?.trim()) || Number.isFinite(l.prazo);

function areaBadge(v, areaKey) {
  const itens = ITENS.filter((it) => it.area === areaKey);
  const st = itens.map((it) => statusEfetivo(it, linhaDe(v, it.id)));
  const feitos = st.filter(Boolean).length, nao = st.filter((s) => s === 'Não').length;
  return `${feitos}/${itens.length} respondidos${nao ? ` · ! ${nao} não atende${nao > 1 ? 'm' : ''}` : ''}`;
}

/** Verdict, per-threshold checks and the Sim/Não/N.A. control. Holds no text inputs, so it can be re-rendered while typing. */
export function verdictHtml(item, linha = {}) {
  const status = statusEfetivo(item, linha);
  const medido = item.criterios.length > 0;
  const r = medido ? avaliar(item, linha.medidas) : null;
  let veredito = '';
  if (status === 'N.A.') veredito = '<span class="verdict na">N.A. · não se aplica</span>';
  else if (r?.ok === true) veredito = `<span class="verdict ok">${ico('check', 'ico-sm')} Atende</span>`;
  else if (r?.ok === false) veredito = `<span class="verdict bad">${ico('alert', 'ico-sm')} Não atende</span>`;
  else if (status === 'Não') veredito = `<span class="verdict bad">${ico('alert', 'ico-sm')} Não atende (sem medição)</span>`;
  else if (medido) veredito = '<span class="verdict pend">— Medição incompleta</span>';

  const checks = r
    ? `<ul class="chk-checks">${r.derivadas.map((d) => `<li class="muted">${esc(d.label)}: <b>${esc(comUnidade(d.valor, d.unit))}</b></li>`).join('')}${r.checks
        .map((c) => {
          const mark = c.ok === true ? `${ico('check', 'ico-sm')} atende` : c.ok === false ? `${ico('alert', 'ico-sm')} não atende` : '—';
          const val = Number.isFinite(c.valor) ? `${esc(comUnidade(c.valor, c.unit))} · ` : '';
          return `<li class="${c.ok === true ? 'ok' : c.ok === false ? 'bad' : ''}"><span>${esc(c.label)}: ${val}limite ${esc(c.limite)}</span> <span class="mark">${mark}</span></li>`;
        })
        .join('')}</ul>`
    : '';

  // Measured items: Sim only from a complete measurement; the measurement also fixes Não.
  const travado = (o) => medido && status !== 'N.A.' && (o === 'Sim' || (o === 'Não' && r?.ok != null));
  const seg = ['Sim', 'Não', 'N.A.']
    .map((o) => {
      const on = status === o;
      const dis = travado(o);
      return `<button type="button" role="radio" aria-checked="${on}" class="seg-btn ${on ? 'on' : ''}" ${dis ? 'disabled aria-disabled="true"' : `data-act="choice" data-path="${esc(rowPath(item.id, 'status'))}" data-value="${esc(o)}"`}>${on ? `${ico('check', 'ico-sm')} ` : ''}${esc(o)}</button>`;
    })
    .join('');
  return `${veredito ? `<div class="verdict-row">${veredito}</div>` : ''}${checks}
    <div class="seg chk-status" role="radiogroup" aria-label="Atende: ${esc(item.item)}">${seg}</div>
    ${medido ? '<p class="help">“Sim” vem da medição completa. Sem medição, marque “Não” se o item falta, ou “N.A.” se não se aplica.</p>' : ''}`;
}

function itemHtml(it, v, field) {
  const l = linhaDe(v, it.id);
  const status = statusEfetivo(it, l);
  return `<div class="chk-item" data-item="${esc(it.id)}">
    <div class="chk-item-head"><b>${esc(it.item)}</b><span class="muted small">${esc(it.ref)} · fonte: ${esc(FONTES[it.fonte].titulo)}</span></div>
    ${it.nota ? `<p class="help">${esc(it.nota)}</p>` : ''}
    ${it.medidas.length ? `<div class="chk-medidas">${it.medidas.map((x) => field({ for: ['acessibilidade'], path: rowPath(it.id, `medidas.${x.key}`), label: `${x.label}${x.opcional ? ' (opcional)' : ''}`, type: 'number', unit: x.unit, half: true, enterkeyhint: 'next' }, v)).join('')}</div>` : ''}
    <div class="chk-verdict" data-verdict="${esc(it.id)}">${verdictHtml(it, l)}</div>
    ${field({ for: ['acessibilidade'], path: rowPath(it.id, 'local'), label: 'Localização', type: 'text', placeholder: 'Ex.: entrada principal, sanitário do térreo', enterkeyhint: 'next' }, v)}
    <div class="chk-acao" ${precisaAcao(status, l) ? '' : 'hidden'}>
      ${field({ for: ['acessibilidade'], path: rowPath(it.id, 'acao'), label: 'Ação corretiva', type: 'textarea', placeholder: 'Ex.: instalar barra de apoio de 0,80 m a 0,75 m do piso' }, v)}
      ${field({ for: ['acessibilidade'], path: rowPath(it.id, 'prazo'), label: 'Prazo', type: 'number', unit: 'dias', half: true, enterkeyhint: 'done' }, v)}
    </div>
  </div>`;
}

export function checklistHtml(v, field, openKey) {
  return `<p class="notice warn">${ico('alert')} <span>${esc(AVISO_FONTES)}</span></p>
    ${AREAS.map((a) => `<details class="acc-sys chk-area" data-sys="area:${esc(a.key)}" ${openKey === `area:${a.key}` ? 'open' : ''}>
      <summary><span>${esc(a.titulo)}</span><span class="badge" data-area-badge="${esc(a.key)}">${esc(areaBadge(v, a.key))}</span></summary>
      <div class="acc-sys-body">${ITENS.filter((it) => it.area === a.key).map((it) => itemHtml(it, v, field)).join('')}</div>
    </details>`).join('')}`;
}

/** Live refresh of one checklist row after its input changed, without touching the inputs. */
function refreshItem(el, v) {
  const it = ITEM[el.dataset.item];
  const l = linhaDe(v, it.id);
  el.querySelector('[data-verdict]').innerHTML = verdictHtml(it, l);
  const acao = el.querySelector('.chk-acao');
  if (acao.hidden && precisaAcao(statusEfetivo(it, l), l)) acao.hidden = false;
  const badge = el.closest('.chk-area')?.querySelector('[data-area-badge]');
  if (badge) badge.textContent = areaBadge(v, it.area);
}

const sugestaoDifere = (acc = {}, s) => Object.entries(s).some(([k, val]) => acc[k] !== val);

export function sugestaoHtml(v) {
  const r = resumoChecklist(v.acc?.checklist);
  const total = ITENS.length;
  const head = `<b>Checklist:</b> ${r.sim} atende${r.sim === 1 ? '' : 'm'} · ${r.nao} não atende${r.nao === 1 ? '' : 'm'} · ${r.na} N.A. · ${r.pendentes} de ${total} pendente${r.pendentes === 1 ? '' : 's'}`;
  if (!r.sugestao) {
    return `<div class="calc block">${head}<p class="small">Responda todos os itens para ver uma sugestão de enquadramento.</p></div>`;
  }
  const s = r.sugestao;
  const linhas = [
    `Acessibilidade universal: <b>${esc(s.universal)}</b>`,
    `Atende LC 754/2013 e normas ABNT: <b>${esc(s.atendeLc754)}</b>`,
    s.enquadramento ? `Enquadramento: <b>${esc(s.enquadramento)}</b>` : 'Enquadramento: <b>Adaptação Razoável</b> (dentro do teto do art. 11) ou <b>Não adaptado, solicita prazo</b>, conforme o caso',
  ];
  return `<div class="calc block ${r.nao ? 'warn' : 'ok'}">${head}
    <p class="small"><b>Sugestão a partir do checklist.</b> A decisão é sua: nada é alterado sem tocar em “Aplicar”.</p>
    <ul>${linhas.map((x) => `<li>${x}</li>`).join('')}</ul>
    ${r.nao ? `<p class="small">Não atendem: ${r.naoAtende.map((it) => esc(it.item)).join('; ')}.</p>` : ''}
    ${sugestaoDifere(v.acc, s) ? '<button type="button" class="btn small" data-act="aplicar-sugestao-acc">Aplicar sugestão</button>' : `<p class="small">${ico('check', 'ico-sm')} Suas respostas seguem a sugestão.</p>`}
  </div>`;
}

// ---------- estabilidade findings ----------

const sistemaDe = (a) => (a.sistema in SISTEMAS_ACHADO ? a.sistema : 'outros');

export const contarAchados = (v, sistema) => (v.sis?.achados ?? []).filter((a) => sistemaDe(a) === sistema).length;

function fissuraHtml(a, i, field, v) {
  const p = `sis.achados.${i}.fissura`;
  const alertas = alertasFissura(a.fissura);
  return `<details class="fissura" ${temFissura(a.fissura) ? 'open' : ''}>
    <summary>Dados da fissura (opcional)</summary>
    <p class="help">Fissuras passivas ou estacionárias ficam graves acima de ${esc(FISSURA_ABERTURA_MM.de.toLocaleString('pt-BR'))}–${esc(FISSURA_ABERTURA_MM.ate.toLocaleString('pt-BR'))} mm de abertura; as ativas progressivas são as mais graves (${esc(FISSURA_ABERTURA_MM.fonte)}).</p>
    ${field({ for: ['estabilidade'], path: `${p}.elemento`, label: 'Elemento', type: 'choice', options: FISSURA.elemento }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.orientacao`, label: 'Orientação', type: 'choice', options: FISSURA.orientacao }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.aberturaMm`, label: 'Abertura', type: 'number', unit: 'mm', half: true, enterkeyhint: 'next' }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.comprimentoM`, label: 'Comprimento', type: 'number', unit: 'm', half: true, enterkeyhint: 'done' }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.atividade`, label: 'Atividade', type: 'choice', options: FISSURA.atividade, segmented: true }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.progressiva`, label: 'Progressiva?', type: 'choice', options: FISSURA.progressiva, segmented: true }, v)}
    <div class="fissura-alerta" data-fissura="${i}">${alertas.map((x) => `<p class="warn-msg">${ico('alert', 'ico-sm')} ${esc(x)}</p>`).join('')}</div>
  </details>`;
}

function achadoHtml(a, i, field, v) {
  const p = `sis.achados.${i}`;
  const sis = sistemaDe(a);
  return `<div class="achado-card" data-achado="${esc(a.id)}">
    <div class="achado-top"><b>Achado ${i + 1}</b>${a.prioridade ? `<span class="badge ${a.prioridade === '1' ? 'bad' : 'warn'}">${a.prioridade === '1' ? `${ico('alert', 'ico-sm')} ` : ''}${esc(PRIORIDADE_LABEL[a.prioridade])}</span>` : '<span class="badge">Sem prioridade</span>'}</div>
    ${field({ for: ['estabilidade'], path: `${p}.descricao`, label: 'Descrição da anomalia ou falha', type: 'textarea', placeholder: 'Ex.: fissura diagonal na alvenaria junto ao canto da janela' }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.local`, label: 'Local', type: 'text', placeholder: 'Ex.: fachada frontal, 1º pavimento', enterkeyhint: 'next' }, v)}
    ${photoStrip(fotoTag(a), SISTEMAS_ACHADO[sis], true)}
    ${sis === 'estruturas' || temFissura(a.fissura) ? fissuraHtml(a, i, field, v) : ''}
    ${field({ for: ['estabilidade'], path: `${p}.origem`, label: 'Origem (NBR 16747)', type: 'choice', checklist: true, options: Object.keys(ORIGENS), optionHelp: ORIGENS }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.prioridade`, label: 'Prioridade (NBR 16747)', type: 'choice', checklist: true, options: Object.keys(PRIORIDADES), optionLabels: PRIORIDADE_LABEL, optionHelp: PRIORIDADES }, v)}
    ${field({ for: ['estabilidade'], path: `${p}.recomendacao`, label: 'Recomendação', type: 'textarea', requiredWhen: () => a.prioridade === '1', placeholder: 'Ex.: monitorar com selos de gesso por 60 dias e reavaliar' }, v)}
    <button type="button" class="btn danger block" data-act="achado-remover" data-index="${i}">${ico('trash', 'ico-sm')} Remover achado ${i + 1}</button>
  </div>`;
}

export function achadosHtml(v, sistema, field) {
  const list = (v.sis?.achados ?? []).map((a, i) => ({ a, i })).filter(({ a }) => sistemaDe(a) === sistema);
  return `<div class="achados">
    <h3 class="achados-head">Achados${list.length ? ` (${list.length})` : ''}</h3>
    ${list.map(({ a, i }) => achadoHtml(a, i, field, v)).join('')}
    <button type="button" class="btn small block" data-act="achado-novo" data-sistema="${esc(sistema)}">${ico('plus', 'ico-sm')} Adicionar achado${sistema === 'outros' ? '' : ` em ${esc(SISTEMAS_ACHADO[sistema])}`}</button>
  </div>`;
}

function refreshFissura(el, v) {
  const a = v.sis?.achados?.[Number(el.dataset.fissura)];
  el.innerHTML = alertasFissura(a?.fissura).map((x) => `<p class="warn-msg">${ico('alert', 'ico-sm')} ${esc(x)}</p>`).join('');
}

/** Called by step.js after an input changed `store.current`. */
export function refreshEstruturados(input) {
  const v = store.current;
  const item = input.closest('[data-item]');
  if (item) refreshItem(item, v);
  const fiss = input.closest('.fissura')?.querySelector('[data-fissura]');
  if (fiss) refreshFissura(fiss, v);
}

export const ACOES = {
  'achado-novo': ({ dataset: { sistema } }) => {
    const v = store.current;
    const list = ((v.sis ??= {}).achados ??= []);
    list.push(novoAchado(sistema));
    scheduleSave(v);
    location.hash = `#/v/${v.id}/sistemas?f=${encodeURIComponent(`sis.achados.${list.length - 1}.descricao`)}`;
  },
  'achado-remover': (btn) => {
    if (!btn.dataset.armed) {
      const label = btn.innerHTML;
      btn.dataset.armed = '1';
      btn.textContent = 'Toque de novo para remover';
      return setTimeout(() => { delete btn.dataset.armed; btn.innerHTML = label; }, 4000);
    }
    const v = store.current;
    const [a] = v.sis.achados.splice(Number(btn.dataset.index), 1);
    // Its photos stay in the photo report, under the system's own strip.
    for (const f of v.fotos ?? []) if (f.tag === fotoTag(a)) f.tag = sistemaDe(a);
    commit();
  },
  'aplicar-sugestao-acc': () => {
    const s = resumoChecklist(store.current.acc?.checklist).sugestao;
    if (!s) return;
    Object.assign((store.current.acc ??= {}), s);
    commit();
  },
};

