import * as db from '../db.js';
import { LAUDOS, AMBIENTES, appliesTo } from '../schema.js';
import { visibleSteps, visibleFields, missingFields, isStepDone, issues, novaVistoria } from '../rules.js';
import { indices, fillConclusaoFromIndices, adaptacaoRazoavel, fmt } from '../calc.js';
import { applyZoneLimits, zoneInfo } from '../zoning.js';
import { applyMask, maskWarning } from '../mask.js';
import { esc, get, set, parseDecimal } from '../util.js';
import { signBanner, signedKinds } from '../docstate.js';
import { onPhotoPick, openPhotoViewer, photoStrip, removePhotoWithUndo, roomBottomBar } from '../photos.js';
import { commit, rerender } from '../router.js';
import { flushSave, scheduleSave, setStatus } from '../save.js';
import { store, photoUrls } from '../state.js';
import { $print, ico, pendencias } from '../ui.js';
import { ACOES, achadosHtml, checklistHtml, contarAchados, refreshEstruturados, sugestaoHtml } from './estruturados.js';

let openSys = 'estruturas';

// ---------- wizard step ----------
export function stepView(root) {
  $print.replaceChildren();
  const v = store.current;
  const steps = visibleSteps(v);
  const idx = steps.findIndex((s) => s.key === store.view.step);
  const step = steps[idx];
  const prev = steps[idx - 1], next = steps[idx + 1];
  const totalPend = issues(v, store.perfil).filter((i) => i.nivel === 'erro').length;

  const segClass = (s) => {
    if (s === step) return 'active';
    const miss = missingFields(s, v).length;
    if (isStepDone(s, v)) return 'done';
    if (v.visited?.[s.key] && miss > 0) return 'warn';
    return '';
  };

  const titleName = v.ident?.razaoSocial || v.ident?.proprietario || 'Nova vistoria';
  const insideRoom = step.key === 'fotos' && store.view.room;

  root.innerHTML = `
    <header class="sticky-head">
      <div class="topbar">
        <a class="icon-btn" href="#/" aria-label="Sair da vistoria">${ico('close')}</a>
        <div class="grow"><div class="title">${esc(titleName)}</div></div>
        <button type="button" id="save-status" class="save ${esc(store.saveState)}" aria-live="polite" ${store.saveState === 'bad' ? 'data-act="retry-save"' : ''}>${esc(store.saveStatus)}</button>
      </div>
      <button type="button" class="prog-btn" data-act="open-steps" aria-label="Ver todas as etapas">
        <div class="prog-segs">${steps.map((s) => `<span class="prog-seg ${segClass(s)}"></span>`).join('')}</div>
        <div class="prog-meta">
          <span>Etapa ${idx + 1} de ${steps.length} · ${esc(step.titulo)}</span>
          <span>${totalPend ? `! ${pendencias(totalPend)}` : '✓ Sem pendências'} ${ico('chevron', 'ico-sm')}</span>
        </div>
      </button>
    </header>
    <main class="page">
      <div id="sign-banner">${signBanner()}</div>
      ${insideRoom ? '' : `<h1 class="step-title">${esc(step.titulo)}</h1><p class="step-desc">${esc(step.descricao)}</p>`}
      ${step.photoTop && step.photoTag ? photoStrip(step.photoTag, step.titulo) : ''}
      <form autocomplete="off">${renderStepFields(visibleFields(step, v), v)}</form>
      ${!step.photoTop && step.photoTag ? photoStrip(step.photoTag, step.titulo) : ''}
    </main>
    ${insideRoom ? roomBottomBar(store.view.room) : `
    <footer class="bottombar">
      ${prev ? `<a class="btn" href="#/v/${esc(v.id)}/${prev.key}">Anterior</a>` : '<span></span>'}
      ${next ? `<a class="btn primary" href="#/v/${esc(v.id)}/${next.key}"><span class="btn-label">Próximo: ${esc(next.titulo)}</span></a>` : `<a class="btn primary" href="#/v/${esc(v.id)}/doc/all">Emitir documentos</a>`}
    </footer>`}
    <dialog class="sheet" id="step-sheet" aria-labelledby="sheet-steps-title">
      <div class="sheet-head"><h2 id="sheet-steps-title">Etapas</h2><button type="button" class="icon-btn" data-act="close-sheet" aria-label="Fechar">${ico('close')}</button></div>
      <div class="sheet-body">
        <ul class="sheet-steps">${steps.map((s, i) => {
          const miss = missingFields(s, v).length;
          const st = s === step ? '● Você está aqui' : isStepDone(s, v) ? '✓ Completa' : v.visited?.[s.key] && miss ? `! ${pendencias(miss)}` : 'Não iniciada';
          const cls = s === step ? 'ok' : isStepDone(s, v) ? 'ok' : v.visited?.[s.key] && miss ? 'warn' : '';
          return `<li><a href="#/v/${esc(v.id)}/${s.key}" ${s === step ? 'aria-current="step"' : ''}><span>${i + 1}. ${esc(s.titulo)}</span><span class="badge ${cls}">${st}</span></a></li>`;
        }).join('')}</ul>
      </div>
    </dialog>
    <dialog class="sheet" id="photo-viewer" aria-labelledby="pv-title">
      <div class="sheet-head"><h2 id="pv-title">Foto</h2><button type="button" class="icon-btn" data-act="close-viewer" aria-label="Fechar">${ico('close')}</button></div>
      <div class="sheet-body" id="pv-body"></div>
    </dialog>`;

  root.addEventListener('submit', (e) => e.preventDefault());
  root.addEventListener('input', onInput);
  root.addEventListener('focusout', onFieldBlur);
  root.addEventListener('click', onAction);
  root.addEventListener('change', onStepChange);
  root.querySelectorAll('textarea').forEach(autoGrow);
}

function renderStepFields(fields, v) {
  let out = '';
  let i = 0;
  while (i < fields.length) {
    const f = fields[i];
    if (f.showWhen && !f.showWhen(v)) { i++; continue; }

    if (f.group === 'recuos') {
      const group = [];
      while (i < fields.length && fields[i].group === 'recuos') group.push(fields[i++]);
      out += renderRecuosTable(group, v);
      continue;
    }

    if (f.sysKey) {
      const sysKey = f.sysKey;
      const group = [];
      while (i < fields.length && fields[i].sysKey === sysKey) group.push(fields[i++]);
      out += renderSystemAccordion(group, v);
      continue;
    }

    out += renderField(f, v);
    i++;
  }
  return out;
}

function renderRecuosTable(fields, v) {
  const rows = new Map();
  for (const f of fields) {
    if (!rows.has(f.recuoRow)) rows.set(f.recuoRow, {});
    rows.get(f.recuoRow)[f.recuoCol] = f;
  }
  const signed = signedKinds();
  const lock = signed.length && appliesTo({ for: ['estabilidade'] }, signed) ? ` <span class="lock" title="Alimenta documento assinado">${ico('lock', 'ico-sm')}</span>` : '';
  return `<div class="recuos-tbl">
    <div class="recuos-head"><span>Recuo${lock}</span><span>De lei (m)</span><span>Existente (m)</span><span></span></div>
    ${[...rows].map(([name, cols]) => {
      const lei = get(v, cols.lei.path);
      const ex = get(v, cols.exist.path);
      const ok = lei != null && lei !== '' && ex != null && ex !== '' ? Number(ex) >= Number(lei) : null;
      return `<div class="recuos-row">
        <span class="recuos-name">${esc(name)}</span>
        <input id="f-${esc(cols.lei.path)}" type="text" inputmode="decimal" data-number name="${esc(cols.lei.path)}" value="${esc(fmt(lei, 4))}" aria-label="${esc(cols.lei.label)}" enterkeyhint="next">
        <input id="f-${esc(cols.exist.path)}" type="text" inputmode="decimal" data-number name="${esc(cols.exist.path)}" value="${esc(fmt(ex, 4))}" aria-label="${esc(cols.exist.label)}" enterkeyhint="next">
        <span class="recuos-st ${ok === true ? 'ok' : ok === false ? 'bad' : ''}">${ok === true ? '✓' : ok === false ? '!' : '—'}</span>
      </div>`;
    }).join('')}
  </div>`;
}

function renderSystemAccordion(group, v) {
  const head = group[0];
  const sysKey = head.sysKey;
  const sisData = v.sis?.[sysKey] ?? {};
  const filled = Boolean((sisData.descricao ?? '').trim() || (sisData.parecer ?? '').trim());
  const nFotos = (v.fotos ?? []).filter((p) => p.tag === sysKey).length;
  const nAchados = contarAchados(v, sysKey);
  const badges = [nFotos ? `${nFotos} foto${nFotos > 1 ? 's' : ''}` : '', nAchados ? `${nAchados} achado${nAchados > 1 ? 's' : ''}` : '', filled ? '✓ Preenchido' : 'Não iniciado'].filter(Boolean).join(' · ');
  return `<details class="acc-sys" data-sys="${esc(sysKey)}" ${openSys === sysKey ? 'open' : ''}>
    <summary><span>${esc(head.heading)}</span><span class="badge ${filled ? 'ok' : ''}">${esc(badges)}</span></summary>
    <div class="acc-sys-body">
      ${head.photoTag ? photoStrip(head.photoTag, head.heading, true) : ''}
      ${group.slice(1).map((f) => renderField(f, v)).join('')}
      ${achadosHtml(v, sysKey, renderField)}
    </div>
  </details>`;
}

function renderField(f, v) {
  if (f.heading) return `<h2 class="field-heading">${esc(f.heading)}</h2>${f.photoTag ? photoStrip(f.photoTag, f.heading, true) : ''}`;
  if (f.computed) return `<div class="computed" data-computed="${f.computed}">${COMPUTED[f.computed](v)}</div>`;
  const val = get(v, f.path);
  const req = f.required || f.requiredWhen?.(v) ? '<span class="req">*</span>' : '';
  const signed = signedKinds();
  const lock = signed.length && appliesTo(f, signed) ? ` <span class="lock" title="Alimenta um documento assinado">${ico('lock', 'ico-sm')}</span>` : '';
  const cls = `field ${f.half ? 'half' : ''} ${f.third ? 'third' : ''}`;
  const path = esc(f.path);
  const lblId = `lbl-${path}`;
  const helpHtml = f.help ? `<p class="help">${esc(f.help)}</p>` : '';
  const legadoHtml = typeof v.legado?.[f.path] === 'string'
    ? `<p class="warn-msg">Valor salvo por uma versão anterior, fora das opções: “${esc(v.legado[f.path])}”. Escolha uma opção; até lá o valor antigo fica guardado.</p>`
    : '';

  if (f.type === 'choice' || f.type === 'multi') {
    const label = `<div class="label" id="${lblId}">${esc(f.label)}${req}${lock}</div>${helpHtml}${legadoHtml}`;
    if (f.type === 'choice' && f.segmented) {
      return `<div class="${cls}">${label}<div class="seg" role="radiogroup" aria-labelledby="${lblId}">${f.options
        .map((o) => `<button type="button" role="radio" aria-checked="${val === o}" class="seg-btn ${val === o ? 'on' : ''}" data-act="choice" data-path="${path}" data-value="${esc(o)}">${val === o ? `${ico('check', 'ico-sm')} ` : ''}${esc(f.optionLabels?.[o] ?? o)}</button>`)
        .join('')}</div></div>`;
    }
    if (f.type === 'choice' && f.checklist) {
      return `<div class="${cls}">${label}<div class="chk-list" role="radiogroup" aria-labelledby="${lblId}">${f.options
        .map((o) => {
          const on = val === o;
          const sub = f.optionHelp?.[o];
          return `<button type="button" role="radio" aria-checked="${on}" class="chk-row ${on ? 'on' : ''}" data-act="choice" data-path="${path}" data-value="${esc(o)}">
            <span class="chk-box">${on ? ico('check', 'ico-sm') : ''}</span>
            <span class="grow"><b>${esc(f.optionLabels?.[o] ?? o)}</b>${sub ? `<span class="chk-sub">${esc(sub)}</span>` : ''}</span>
          </button>`;
        })
        .join('')}</div></div>`;
    }
    if (f.type === 'choice') {
      return `<div class="${cls}">${label}<div class="chips" role="radiogroup" aria-labelledby="${lblId}">${f.options
        .map((o) => `<button type="button" role="radio" aria-checked="${val === o}" class="chip ${val === o ? 'on' : ''}" data-act="choice" data-path="${path}" data-value="${esc(o)}">${val === o ? ico('check', 'ico-sm') : ''}${esc(f.optionLabels?.[o] ?? o)}</button>`)
        .join('')}</div></div>`;
    }
    if (f.checklist) {
      return `<div class="${cls}">${label}<div class="chk-list" role="group" aria-labelledby="${lblId}">${f.options
        .map((o) => {
          const on = (val ?? []).includes(o);
          const sub = f.optionHelp?.[o];
          return `<button type="button" aria-pressed="${on}" class="chk-row ${on ? 'on' : ''}" data-act="multi" data-path="${path}" data-value="${esc(o)}">
            <span class="chk-box">${on ? ico('check', 'ico-sm') : ''}</span>
            <span class="grow"><b>${esc(f.optionLabels?.[o] ?? o)}</b>${sub ? `<span class="chk-sub">${esc(sub)}</span>` : ''}</span>
          </button>`;
        })
        .join('')}</div></div>`;
    }
    return `<div class="${cls}">${label}<div class="chips" role="group" aria-labelledby="${lblId}">${f.options
      .map((o) => {
        const on = (val ?? []).includes(o);
        return `<button type="button" aria-pressed="${on}" class="chip ${on ? 'on' : ''}" data-act="multi" data-path="${path}" data-value="${esc(o)}">${on ? ico('check', 'ico-sm') : ''}${esc(f.optionLabels?.[o] ?? o)}</button>`;
      })
      .join('')}</div></div>`;
  }

  const label = `<label class="label" for="f-${path}">${esc(f.label)}${req}${lock}</label>${helpHtml}`;
  if (f.type === 'textarea') {
    const curText = String(val ?? '');
    return `<div class="${cls}">${label}<textarea id="f-${path}" name="${path}" rows="3" placeholder="${esc(f.placeholder ?? '')}">${esc(val)}</textarea>
      ${f.sugestoes?.length ? `<div class="sugestoes">${f.sugestoes.map((s) => {
        const on = curText.includes(s);
        return `<button type="button" class="sug ${on ? 'on' : ''}" data-act="suggest" data-exclusive="${f.exclusiveSugestoes ? '1' : '0'}" data-path="${path}" data-value="${esc(s)}">${on ? ico('check', 'ico-sm') : ico('plus', 'ico-sm')}<span>${on ? 'Inserida: ' : ''}${esc(s)}</span></button>`;
      }).join('')}</div>` : ''}</div>`;
  }

  const attrs = [
    f.autocomplete ? `autocomplete="${esc(f.autocomplete)}"` : '',
    f.autocapitalize ? `autocapitalize="${esc(f.autocapitalize)}"` : '',
    f.enterkeyhint ? `enterkeyhint="${esc(f.enterkeyhint)}"` : '',
    f.mask ? `data-mask="${esc(f.mask)}"` : '',
  ].filter(Boolean).join(' ');

  if (f.type === 'number') {
    const input = `<input id="f-${path}" type="text" inputmode="decimal" data-number name="${path}" value="${esc(fmt(val, 4))}" placeholder="${esc(f.placeholder ?? '')}" aria-describedby="err-${path}" ${attrs}>`;
    return `<div class="${cls}">${label}${f.unit ? `<div class="input-wrap">${input}<span class="unit">${esc(f.unit)}</span></div>` : input}<p class="err-msg" id="err-${path}" hidden></p></div>`;
  }

  const input = `<input id="f-${path}" type="${f.type}" ${f.inputmode ? `inputmode="${esc(f.inputmode)}"` : ''} name="${path}" value="${esc(val)}" placeholder="${esc(f.placeholder ?? '')}" ${attrs}>`;
  return `<div class="${cls}">${label}${f.unit ? `<div class="input-wrap">${input}<span class="unit">${esc(f.unit)}</span></div>` : input}${f.mask ? `<p class="warn-msg" id="warn-${path}" hidden></p>` : ''}</div>`;
}

function autoGrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = `${Math.max(88, ta.scrollHeight)}px`;
}

function onInput(e) {
  const t = e.target;
  if (!t.name) return;
  if (t.tagName === 'TEXTAREA') autoGrow(t);
  if (t.dataset.mask) t.value = applyMask(t.dataset.mask, t.value);
  if (t.hasAttribute('data-number')) {
    const n = parseDecimal(t.value);
    const bad = Number.isNaN(n);
    t.classList.toggle('invalid', bad);
    t.setAttribute('aria-invalid', bad ? 'true' : 'false');
    const errEl = document.getElementById(`err-${t.name}`);
    if (errEl) {
      errEl.hidden = !bad;
      errEl.textContent = bad ? '! Use só números, ex.: 1,5' : '';
    }
    if (bad) {
      setStatus('! Não salvo', 'bad');
      return;
    }
    set(store.current, t.name, n ?? '');
    refreshComputed(t.closest('main'));
  } else {
    set(store.current, t.name, t.value);
  }
  refreshEstruturados(t);
  scheduleSave(store.current);
}

function onFieldBlur(e) {
  const t = e.target;
  if (t.hasAttribute('data-number') && !t.classList.contains('invalid')) t.value = fmt(get(store.current, t.name), 4);
  if (t.dataset.mask) {
    const warn = maskWarning(t.dataset.mask, t.value);
    const wEl = document.getElementById(`warn-${t.name}`);
    if (wEl) {
      wEl.hidden = !warn;
      wEl.textContent = warn ? `! ${warn}` : '';
    }
  }
}

const ACTIONS = {
  choice: ({ dataset: { path, value } }) => {
    set(store.current, path, get(store.current, path) === value ? '' : value);
    if (get(store.current, path)) delete store.current.legado?.[path];
    if (path === 'ident.zoneamento') applyZoneLimits(store.current);
    commit();
  },
  multi: ({ dataset: { path, value } }) => {
    const s = new Set(get(store.current, path) ?? []);
    s.has(value) ? s.delete(value) : s.add(value);
    set(store.current, path, [...s]);
    delete store.current.legado?.[path];
    commit();
  },
  suggest: (btn) => {
    const field = btn.closest('.field');
    const ta = field.querySelector('textarea');
    const val = btn.dataset.value;
    const exclusive = btn.dataset.exclusive === '1';
    let text = ta.value;
    if (text.includes(val)) {
      text = text.replace(val, '').replace(/\s{2,}/g, ' ').trim();
    } else {
      if (exclusive) {
        field.querySelectorAll('.sug').forEach((b) => {
          text = text.replace(b.dataset.value, '');
        });
        text = text.replace(/\s{2,}/g, ' ').trim();
      }
      text = text ? `${text} ${val}` : val;
    }
    ta.value = text;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    rerender();
  },
  'aplicar-urb': () => {
    fillConclusaoFromIndices(store.current);
    commit();
  },
  'aplicar-zona': () => {
    applyZoneLimits(store.current);
    commit();
  },
  'retry-save': () => {
    store.pending = store.current;
    flushSave();
  },
  'open-steps': () => document.getElementById('step-sheet')?.showModal(),
  'close-sheet': () => document.getElementById('step-sheet')?.close(),
  'open-room': ({ dataset: { room } }) => {
    location.hash = `#/v/${store.current.id}/fotos/${encodeURIComponent(room)}`;
  },
  'add-room': () => {
    const sel = document.getElementById('new-room-sel');
    const custom = document.getElementById('new-room-txt');
    const room = (custom?.value || sel?.value || '').trim();
    if (!room) return;
    location.hash = `#/v/${store.current.id}/fotos/${encodeURIComponent(room)}`;
  },
  'open-photo': ({ dataset: { id } }) => openPhotoViewer(id),
  'close-viewer': () => document.getElementById('photo-viewer')?.close(),
  'remove-photo': ({ dataset: { id } }) => removePhotoWithUndo(id),
  duplicar: async () => {
    const copy = novaVistoria(store.current);
    await db.putVistoria(copy);
    location.hash = `#/v/${copy.id}/vistoria`;
  },
  excluir: (btn) => excluir(btn),
  ...ACOES,
};

function onAction(e) {
  const sum = e.target.closest('details.acc-sys > summary');
  if (sum) openSys = sum.parentElement.dataset.sys;
  const t = e.target.closest('[data-act]');
  if (t) ACTIONS[t.dataset.act]?.(t);
}

async function onStepChange(e) {
  const t = e.target;
  if (t.dataset.photo) return onPhotoPick(e);
}

async function excluir(btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Toque de novo para excluir definitivamente';
    return setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Excluir vistoria'; }, 4000);
  }
  store.pending = null;
  await db.deleteVistoria(store.current.id);
  store.current = null;
  location.hash = '#/';
}

function refreshComputed(scope) {
  scope.querySelectorAll('[data-computed]').forEach((el) => {
    if (COMPUTED[el.dataset.computed].live) el.innerHTML = COMPUTED[el.dataset.computed](store.current);
  });
  // Update live Recuos row status badges when numbers change
  scope.querySelectorAll('.recuos-row').forEach((row) => {
    const [i1, i2] = row.querySelectorAll('input');
    const st = row.querySelector('.recuos-st');
    const a = parseDecimal(i1.value), b = parseDecimal(i2.value);
    const ok = a != null && !Number.isNaN(a) && b != null && !Number.isNaN(b) ? b >= a : null;
    st.textContent = ok === true ? '✓' : ok === false ? '!' : '—';
    st.className = `recuos-st ${ok === true ? 'ok' : ok === false ? 'bad' : ''}`;
  });
}

const live = (fn) => Object.assign(fn, { live: true });

const COMPUTED = {
  checklistAcc: (v) => checklistHtml(v, renderField, openSys),
  sugestaoEnq: live(sugestaoHtml),
  achadosOutros: (v) => achadosHtml(v, 'outros', renderField),
  zoneamento: live((v) => {
    const info = zoneInfo(v.ident?.zoneamento, v.ident?.classeVia);
    if (!info) return '<div class="calc block muted">Escolha o zoneamento (LC 893/2020) para ver e preencher os limites do Quadro 01.</div>';
    const rec = (label, n) => `${label}: ${n != null ? `${fmt(n)} m` : '—'}`;
    return `<div class="calc block">
      <b>${esc(info.zona)} — ${esc(info.nome)}</b>
      <ul>
        <li>T.O. máx.: ${info.txOcupLei != null ? `${fmt(info.txOcupLei, 0)}%` : 'conforme lei específica'} · C.A. básico: ${info.coefLei != null ? fmt(info.coefLei, 1) : '—'}${info.caNota ? ` (${esc(info.caNota)})` : ''}</li>
        <li>Permeabilidade mín.: ${info.permeabilidade != null ? `${fmt(info.permeabilidade, 0)}%` : '—'} · Lote mín.: ${info.loteMin != null ? `${fmt(info.loteMin, 0)} m²` : esc(info.loteMinNota || '—')}</li>
        <li>Recuos: ${rec('Frontal', info.recuoFrontalLei)} · ${rec('Lat. D/E', info.recuoDirLei)} · ${rec('Fundos', info.recuoFundosLei)}</li>
        ${info.gabarito != null ? `<li>Gabarito máx. para a via: <b>${info.gabarito} pavimentos</b>${info.usos ? ` · Usos: ${esc(info.usos)}` : ''}</li>` : ''}
      </ul>
      ${info.notas.length ? `<p class="muted small m-0 mt-6">${info.notas.map(esc).join(' ')}</p>` : ''}
      <button type="button" class="btn small" data-act="aplicar-zona">Aplicar limites da zona (LC 893/2020)</button>
    </div>`;
  }),
  indices: live((v) => {
    const ix = indices(v.im);
    return `<div class="calc">
      <div><span class="muted">Taxa de ocupação efetiva</span><b>${ix.txEfetiva != null ? `${fmt(ix.txEfetiva)} %` : '—'}</b></div>
      <div><span class="muted">Coef. aproveitamento efetivo</span><b>${ix.coefEfetivo != null ? fmt(ix.coefEfetivo, 3) : '—'}</b></div>
    </div>`;
  }),
  urbanisticas: live((v) => {
    const ix = indices(v.im);
    const line = (nome, r, extra = '') =>
      r ? `<li class="${r.atende ? 'ok' : 'bad'}">${nome}: ${r.atende ? 'atende' : 'não atende'}${extra}</li>` : `<li class="muted">${nome}: dados insuficientes</li>`;
    return `<div class="calc block">
      <div class="muted">Cálculo a partir da etapa Imóvel</div>
      <ul>
        ${line('Recuos', ix.recuos, ix.recuos?.falhos.length ? ` (${ix.recuos.falhos.join(', ')})` : '')}
        ${line('Taxa de ocupação', ix.txOcup, ix.txOcup && !ix.txOcup.atende ? ` — ${fmt(ix.txOcup.desacordo)} m² em desacordo` : '')}
        ${line('Coef. de aproveitamento', ix.coef, ix.coef && !ix.coef.atende ? ` — ${fmt(ix.coef.desacordo)} m² em desacordo` : '')}
      </ul>
      ${ix.recuos || ix.txOcup || ix.coef ? '<button type="button" class="btn small" data-act="aplicar-urb">Preencher com o cálculo</button>' : ''}
    </div>`;
  }),
  adaptacao: live((v) => {
    const ar = adaptacaoRazoavel(v.acc);
    if (!ar) return '<div class="calc block muted">Informe porte e receita bruta para calcular o teto do art. 11.</div>';
    return `<div class="calc block ${ar.dentroDoTeto === false ? 'bad' : ''}">
      Teto de adaptação: <b>${fmt(ar.pct, 1)}%</b> da receita = <b>R$ ${fmt(ar.teto)}</b>
      ${ar.alt ? `<br>Leitura alternativa do art. 11 para este porte: <b>${fmt(ar.alt.pct, 1)}%</b> = <b>R$ ${fmt(ar.alt.teto)}</b> — confirme com a Prefeitura.` : ''}
      ${ar.custo != null ? `<br>Custo informado R$ ${fmt(ar.custo)} — ${ar.dentroDoTeto ? 'dentro do teto' : 'acima do teto'}` : ''}
    </div>`;
  }),
  fotos: (v) => {
    const fotos = v.fotos ?? [];
    if (store.view.room) {
      const list = fotos.filter((f) => f.ambiente === store.view.room);
      return `
        <div class="row mb-12">
          <a class="btn small" href="#/v/${esc(v.id)}/fotos">${ico('back', 'ico-sm')} Ambientes</a>
          <h1 class="step-title grow m-0">${esc(store.view.room)}</h1>
          <span class="badge">${list.length}</span>
        </div>
        ${list.length ? `<div class="photo-tiles">${list.map((f) => `
          <button type="button" class="photo-tile" data-act="open-photo" data-id="${esc(f.id)}">
            <img src="${esc(photoUrls.get(f.id))}" alt="${esc(f.ambiente)}">
            ${f.lat != null ? `<span class="tile-gps">${ico('pin', 'ico-sm')} GPS</span>` : ''}
            ${f.legenda ? `<span class="tile-cap">${esc(f.legenda)}</span>` : ''}
          </button>`).join('')}</div>` : '<p class="muted">Nenhuma foto neste ambiente ainda. Use os botões abaixo para fotografar ou escolher da galeria.</p>'}`;
    }
    const byRoom = new Map();
    for (const f of fotos) {
      const r = f.ambiente || 'Outro';
      if (!byRoom.has(r)) byRoom.set(r, []);
      byRoom.get(r).push(f);
    }
    const suggested = AMBIENTES.filter((a) => !byRoom.has(a));
    return `
      <p class="muted small m-0 mb-8">${fotos.length} foto${fotos.length === 1 ? '' : 's'} em ${byRoom.size} ambiente${byRoom.size === 1 ? '' : 's'}.</p>
      <div class="rooms-grid">
        ${[...byRoom].map(([room, list]) => `
          <button type="button" class="room-card" data-act="open-room" data-room="${esc(room)}">
            <img src="${esc(photoUrls.get(list[0].id))}" alt="${esc(room)}">
            <div class="room-card-title"><span>${esc(room)}</span><span class="badge ok">${list.length}</span></div>
          </button>`).join('')}
      </div>
      <h2 class="field-heading">Adicionar fotos em…</h2>
      <div class="chips">${suggested.slice(0, 8).map((a) => `<button type="button" class="chip" data-act="open-room" data-room="${esc(a)}">${ico('plus', 'ico-sm')} ${esc(a)}</button>`).join('')}</div>
      <div class="row mt-12">
        <select id="new-room-sel" aria-label="Escolher ambiente">${AMBIENTES.map((a) => `<option>${esc(a)}</option>`).join('')}</select>
        <button type="button" class="btn" data-act="add-room">Abrir</button>
      </div>`;
  },
  revisao: (v) => {
    const all = issues(v, store.perfil);
    const erros = all.filter((i) => i.nivel === 'erro'), alertas = all.filter((i) => i.nivel === 'alerta');
    const item = (p) => {
      const href = p.step === 'perfil'
        ? `#/perfil${p.path ? `?f=${encodeURIComponent(p.path)}` : ''}`
        : `#/v/${esc(v.id)}/${p.step}${p.path ? `?f=${encodeURIComponent(p.path)}` : ''}`;
      return `<li><a href="${href}"><span>${esc(p.label)}</span>${ico('chevron', 'ico-sm')}</a></li>`;
    };
    const roomsCount = new Set((v.fotos ?? []).map((f) => f.ambiente)).size;
    const ix = indices(v.im);
    return `
      <div class="calc block ${erros.length ? 'warn' : 'ok'}">
        ${erros.length ? `<b>${ico('alert', 'ico-sm')} ${pendencias(erros.length)}</b><ul class="pend-list">${erros.map(item).join('')}</ul>` : `<b>${ico('check', 'ico-sm')} Campos obrigatórios preenchidos.</b>`}
        ${alertas.length ? `<div class="mt-10"><b>Alertas</b><ul class="alertas">${alertas.map(item).join('')}</ul></div>` : ''}
        ${erros.length ? '<p class="muted small m-0 mt-8">Você ainda pode emitir; campos vazios saem com linha para preenchimento manual.</p>' : ''}
      </div>
      <h2 class="field-heading">Resumo para conferência</h2>
      <div class="calc block">
        <ul class="summary-list">
          <li><b>Imóvel / Empresa:</b> ${esc(v.ident?.razaoSocial || v.ident?.proprietario || 'Não informado')}</li>
          <li><b>Endereço:</b> ${esc([v.ident?.logradouro, v.ident?.numero, v.ident?.bairro].filter(Boolean).join(', ') || 'Não informado')}</li>
          <li><b>Vistoria:</b> ${v.vistoria?.data ? new Date(`${v.vistoria.data}T12:00`).toLocaleDateString('pt-BR') : '—'} · ART/RRT ${esc(v.vistoria?.art || '—')}</li>
          ${v.laudos?.includes('estabilidade') ? `<li><b>Urbanístico:</b> ${ix.recuos ? (ix.recuos.atende ? 'Recuos OK' : `Recuos em desacordo (${ix.recuos.falhos.join(', ')})`) : 'Recuos não informados'}</li>` : ''}
          <li><b>Fotos:</b> ${(v.fotos ?? []).length} em ${roomsCount} ambiente${roomsCount === 1 ? '' : 's'}</li>
        </ul>
      </div>
      <h2 class="field-heading">Documentos selecionados</h2>
      <div class="doc-buttons">
        ${(v.laudos ?? []).map((l) => `<a class="btn block" href="#/v/${esc(v.id)}/doc/${l}">${esc(LAUDOS[l])}</a>`).join('')}
        ${v.fotos?.length ? `<a class="btn block" href="#/v/${esc(v.id)}/doc/fotos">Relatório fotográfico (${v.fotos.length})</a>` : ''}
      </div>
      <details class="more-menu mt-16">
        <summary>Mais ações (duplicar, excluir)</summary>
        <div class="doc-buttons mt-8">
          <button type="button" class="btn block" data-act="duplicar">Duplicar vistoria (mesmo imóvel)</button>
          <button type="button" class="btn danger block" data-act="excluir">Excluir vistoria</button>
        </div>
      </details>`;
  },
};
