import * as db from './db.js';
import { WrongSecret } from './crypto.js';
import { esc } from './util.js';
import { pendingPhotoDeletes } from './photos.js';
import { route } from './router.js';
import { flushSave } from './save.js';
import { store, photoUrls } from './state.js';
import { $app, $print, motivo, toast } from './ui.js';

let lastActivity = Date.now();

const touchActivity = () => { lastActivity = Date.now(); };
for (const ev of ['pointerdown', 'keydown', 'input']) addEventListener(ev, touchActivity, { passive: true });
addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? flushSave() : checkIdle()));
addEventListener('pagehide', flushSave);
setInterval(checkIdle, 30_000);

function checkIdle() {
  if (!db.isLocked() && Date.now() - lastActivity >= store.lockMin * 60_000) lockNow();
}

export async function lockNow() {
  await flushSave();
  for (const [id, entry] of pendingPhotoDeletes) {
    clearTimeout(entry.timer);
    pendingPhotoDeletes.delete(id);
    await db.deleteFoto(id).catch(() => {});
  }
  db.lock();
  store.current = null;
  store.perfil = {};
  store.assinados = [];
  store.docState = new Map();
  store.docHashes = new Map();
  photoUrls.forEach((url) => URL.revokeObjectURL(url));
  photoUrls.clear();
  $print.replaceChildren();
  lockView();
}

export async function lockView(vs) {
  vs ??= await db.vaultState();
  if (vs.state === 'unlocked') return openApp();
  document.title = 'Laudos BP';
  const root = document.createElement('div');
  let mode = vs.entrada === 'senha' ? 'senha' : 'pin';

  if (vs.state === 'none') {
    const renderSetup = (errMsg = '') => {
      const isPin = mode === 'pin';
      root.innerHTML = `
        <header class="topbar"><div class="grow"><div class="eyebrow">LGPD · Proteção local</div><div class="title">Laudos BP</div></div></header>
        <main class="vault-wrap">
          <section class="vault-card">
            <h1 class="step-title m-0">Criar bloqueio do aparelho</h1>
            <p class="muted m-0 t-help">Seus dados (CPF, RG, endereços e fotos) ficam criptografados neste aparelho com AES-256-GCM. Se você esquecer o PIN ou a frase-senha, não é possível recuperá-los — exporte backups com frequência.</p>
            <div class="seg" role="radiogroup" aria-label="Tipo de bloqueio">
              <button type="button" class="seg-btn ${isPin ? 'on' : ''}" data-mode="pin">PIN (6+ dígitos)</button>
              <button type="button" class="seg-btn ${!isPin ? 'on' : ''}" data-mode="senha">Frase-senha</button>
            </div>
            <form id="setup-form" autocomplete="off">
              <div class="field"><label class="label" for="s-1">${isPin ? 'PIN (mínimo 6 dígitos)' : 'Frase-senha (mínimo 8 caracteres)'}</label>
                <input id="s-1" type="password" inputmode="${isPin ? 'numeric' : 'text'}" autocomplete="new-password" required></div>
              <div class="field"><label class="label" for="s-2">Confirmar ${isPin ? 'PIN' : 'frase-senha'}</label>
                <input id="s-2" type="password" inputmode="${isPin ? 'numeric' : 'text'}" autocomplete="new-password" required></div>
              ${errMsg ? `<p class="bad-text" role="alert">${esc(errMsg)}</p>` : ''}
              <button type="submit" class="btn primary block">Proteger e entrar</button>
            </form>
          </section>
        </main>`;
    };
    renderSetup();
    root.addEventListener('click', (e) => {
      const m = e.target.closest('[data-mode]')?.dataset.mode;
      if (!m || m === mode) return;
      mode = m;
      renderSetup();
    });
    root.addEventListener('submit', async (e) => {
      e.preventDefault();
      const s1 = root.querySelector('#s-1').value;
      const s2 = root.querySelector('#s-2').value;
      if (mode === 'pin' && !/^\d{6,}$/.test(s1)) return renderSetup('O PIN deve ter pelo menos 6 dígitos numéricos.');
      if (mode === 'senha' && s1.length < 8) return renderSetup('A frase-senha deve ter pelo menos 8 caracteres.');
      if (s1 !== s2) return renderSetup('Os dois campos não coincidem.');
      const btn = root.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = 'Configurando…';
      try {
        await db.setup(s1, mode);
        await openApp();
      } catch (err) {
        renderSetup(motivo(err));
      }
    });
  } else {
    const isPin = vs.entrada === 'pin';
    root.innerHTML = `
      <header class="topbar"><div class="grow"><div class="eyebrow">Bloqueado</div><div class="title">Laudos BP</div></div></header>
      <main class="vault-wrap">
        <section class="vault-card">
          <h1 class="step-title m-0">Desbloquear dados</h1>
          <p class="muted m-0 t-help">Digite seu ${isPin ? 'PIN' : 'frase-senha'} para acessar as vistorias armazenadas neste aparelho.</p>
          <form id="unlock-form" autocomplete="off">
            <div class="field"><label class="label" for="u-secret">${isPin ? 'PIN' : 'Frase-senha'}</label>
              <input id="u-secret" type="password" inputmode="${isPin ? 'numeric' : 'text'}" autocomplete="current-password" required></div>
            <p class="bad-text" id="unlock-err" role="alert" hidden></p>
            <button type="submit" class="btn primary block">Desbloquear</button>
          </form>
          <details class="vault-details">
            <summary>Esqueci meu ${isPin ? 'PIN' : 'frase-senha'}</summary>
            <p class="muted t-help m-0 mt-8 mb-8">Por segurança (LGPD), os dados não podem ser recuperados sem o segredo. Você pode apagar todos os dados deste aparelho para recomeçar ou importar um backup.</p>
            <button type="button" class="btn danger block" data-act="wipe">Apagar todos os dados deste aparelho</button>
          </details>
        </section>
      </main>`;
    root.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = root.querySelector('#unlock-err');
      const btn = root.querySelector('button[type="submit"]');
      const secret = root.querySelector('#u-secret').value;
      errEl.hidden = true;
      btn.disabled = true;
      btn.textContent = 'Abrindo…';
      try {
        await db.unlock(secret);
        await openApp();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = 'Desbloquear';
        errEl.textContent = err instanceof WrongSecret ? err.message : motivo(err);
        errEl.hidden = false;
      }
    });
    root.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act="wipe"]');
      if (!btn) return;
      if (!btn.dataset.armed) {
        btn.dataset.armed = '1';
        btn.textContent = 'Toque de novo para apagar definitivamente';
        return setTimeout(() => { delete btn.dataset.armed; btn.textContent = 'Apagar todos os dados deste aparelho'; }, 4000);
      }
      try {
        await db.wipe();
        lockView({ state: 'none', entrada: 'pin' });
      } catch (err) {
        toast(motivo(err));
      }
    });
  }
  $app.replaceChildren(root);
}

export async function openApp() {
  lastActivity = Date.now();
  store.perfil = (await db.getConfig('perfil')) ?? {};
  const lm = await db.getConfig('lockMin');
  store.lockMin = Number.isFinite(lm) ? Math.min(120, Math.max(1, lm)) : 10;
  route();
}
