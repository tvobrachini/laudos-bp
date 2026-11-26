import * as db from '../db.js';
import { visibleSteps, issues, isStepDone, novaVistoria } from '../rules.js';
import { esc } from '../util.js';
import { lockNow } from '../lock.js';
import { rerender } from '../router.js';
import { store } from '../state.js';
import { $print, ico, pendencias } from '../ui.js';

let skipOnboarding = false;
let homeSearch = '';

export function homeView(root) {
  $print.replaceChildren();
  const primeiroNome = (store.perfil.nome || '').trim().split(/\s+/)[0];
  root.innerHTML = `
    <header class="sticky-head">
      <div class="topbar">
        <div class="grow"><div class="title">${esc(primeiroNome ? `Olá, ${primeiroNome}` : 'Laudos BP')}</div></div>
        <button type="button" class="icon-btn" data-act="lock" aria-label="Bloquear agora">${ico('lock')}</button>
        <a class="icon-btn" href="#/perfil" aria-label="Perfil, segurança e backup">${ico('settings')}</a>
      </div>
    </header>
    <main class="page" id="home-main">
      <p class="muted">Carregando…</p>
    </main>
    <footer class="bottombar" id="home-bar" hidden>
      <button type="button" class="btn primary block" data-act="nova">${ico('plus')} Nova vistoria</button>
    </footer>`;

  root.addEventListener('click', async (e) => {
    if (e.target.closest('[data-act="lock"]')) return lockNow();
    if (e.target.closest('[data-act="skip-onb"]')) { skipOnboarding = true; return rerender(); }
    if (!e.target.closest('[data-act="nova"]')) return;
    const v = novaVistoria();
    await db.putVistoria(v);
    location.hash = `#/v/${v.id}/vistoria`;
  });

  db.listVistorias().then((list) => {
    const main = root.querySelector('#home-main');
    const bar = root.querySelector('#home-bar');
    const needsProfile = !store.perfil.nome || !store.perfil.crea;
    const PILOTO = `<div class="notice">${ico('alert')} <span><b>Versão de teste.</b> Os dados ficam só neste aparelho. Use dados de teste ou poucos casos reais e exporte o backup em Perfil › Backup com frequência.</span></div>`;
    if (!list.length && needsProfile && !skipOnboarding) {
      bar.hidden = true;
      main.innerHTML = `
        ${PILOTO}
        <section class="vault-card mt-4">
          <h1 class="step-title">Vistorias no celular, laudos prontos para a Prefeitura</h1>
          <p class="step-desc mb-4">Antes de emitir seu primeiro laudo, preencha seus dados profissionais (levam 1 minuto e vão em todos os documentos).</p>
          <a class="btn primary block" href="#/perfil">Configurar meus dados</a>
          <button type="button" class="btn block" data-act="skip-onb">Fazer depois</button>
        </section>`;
      return;
    }

    bar.hidden = false;
    if (!list.length) {
      main.innerHTML = `
        ${PILOTO}
        ${needsProfile ? `<a class="notice warn" href="#/perfil">${ico('alert')} <span>Configure seu nome e CREA/CAU — eles entram em todos os laudos.</span></a>` : ''}
        <div class="vault-card"><p class="muted m-0">Nenhuma vistoria ainda. Toque em <b>+ Nova vistoria</b> abaixo para começar.</p></div>`;
      return;
    }

    const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
    const renderCards = () => {
      const q = homeSearch.trim().toLowerCase();
      const filtered = q
        ? sorted.filter((v) =>
            [v.ident?.razaoSocial, v.ident?.proprietario, v.ident?.logradouro, v.ident?.bairro]
              .some((s) => (s ?? '').toLowerCase().includes(q))
          )
        : sorted;
      const emAndamento = [];
      const prontas = [];
      for (const v of filtered) {
        const erros = issues(v, store.perfil).filter((i) => i.nivel === 'erro').length;
        (erros ? emAndamento : prontas).push({ v, erros });
      }
      const cardHtml = ({ v, erros }) => {
        const steps = visibleSteps(v);
        const doneCount = steps.filter((s) => isStepDone(s, v)).length;
        const targetStep = v.lastStep && steps.some((s) => s.key === v.lastStep) ? v.lastStep : steps[0].key;
        const nFotos = v.fotos?.length ?? 0;
        return `<li class="card"><a href="#/v/${esc(v.id)}/${esc(targetStep)}">
          <div class="card-top">
            <span class="badge ${erros ? 'warn' : 'ok'}">${erros ? `${ico('alert', 'ico-sm')} ${pendencias(erros)}` : `${ico('check', 'ico-sm')} Pronto para emitir`}</span>
            <span class="muted">${v.vistoria?.data ? new Date(`${v.vistoria.data}T12:00`).toLocaleDateString('pt-BR') : ''}</span>
          </div>
          <div class="card-title">${esc(v.ident?.razaoSocial || v.ident?.proprietario || 'Sem identificação')}</div>
          <div class="muted small">${esc([v.ident?.logradouro, v.ident?.numero, v.ident?.bairro].filter(Boolean).join(', ') || 'Endereço não informado')}</div>
          <div class="prog-segs m-0 mt-10 mb-6">${steps.map((s) => `<span class="prog-seg ${isStepDone(s, v) ? 'done' : ''}"></span>`).join('')}</div>
          <div class="card-top m-0"><span class="muted">${doneCount}/${steps.length} etapas · ${nFotos} foto${nFotos === 1 ? '' : 's'}</span></div>
        </a></li>`;
      };
      const section = (title, items) =>
        items.length ? `<h2 class="section-title">${title} (${items.length})</h2><ul class="cards">${items.map(cardHtml).join('')}</ul>` : '';
      const out = root.querySelector('#cards-wrap');
      out.innerHTML = filtered.length
        ? `${section('Em andamento', emAndamento)}${section('Prontas para emitir', prontas)}`
        : '<p class="muted">Nenhuma vistoria corresponde à busca.</p>';
    };

    main.innerHTML = `
      ${PILOTO}
        ${needsProfile ? `<a class="notice warn" href="#/perfil">${ico('alert')} <span>Configure seu nome e CREA/CAU — eles entram em todos os laudos.</span></a>` : ''}
      ${sorted.length >= 5 ? `<div class="search-box">${ico('search')}<input id="home-search" type="search" placeholder="Buscar por empresa, proprietário ou rua…" value="${esc(homeSearch)}" aria-label="Buscar vistoria"></div>` : ''}
      <div id="cards-wrap"></div>`;
    renderCards();
    root.querySelector('#home-search')?.addEventListener('input', (e) => {
      homeSearch = e.target.value;
      renderCards();
    });
  });
}
