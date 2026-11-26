import * as db from '../db.js';
import { toBackup, parseBackup, BackupError, encryptBackup, decryptBackup, isEncryptedBackup, backupSecretKind, forcaFraseSenha } from '../backup.js';
import { WrongSecret } from '../crypto.js';
import { esc, localISODate } from '../util.js';
import { lockNow } from '../lock.js';
import { setStatus } from '../save.js';
import { store } from '../state.js';
import { $print, ico, motivo } from '../ui.js';

function backupBadgeHtml() {
  if (!store.perfil.ultimoBackup) return '<span class="badge warn">Nenhum backup exportado neste aparelho</span>';
  const dias = Math.floor((Date.now() - store.perfil.ultimoBackup) / 86_400_000);
  const dt = new Date(store.perfil.ultimoBackup).toLocaleDateString('pt-BR');
  return `<span class="badge ${dias > 7 ? 'warn' : 'ok'}">Último backup: ${dt}${dias > 7 ? ` (${dias} dias)` : ''}</span>`;
}

export function perfilView(root) {
  $print.replaceChildren();
  root.innerHTML = `
    <header class="sticky-head">
      <div class="topbar">
        <a class="icon-btn" href="#/" aria-label="Voltar">${ico('back')}</a>
        <div class="grow"><div class="title">Perfil, segurança e backup</div></div>
        <span id="save-status" class="save"></span>
      </div>
    </header>
    <main class="page compact-bottom">
      <form id="perfil-form" autocomplete="on">
        <div class="field"><label class="label" for="p-nome">Nome do profissional<span class="req">*</span></label><input id="p-nome" name="nome" value="${esc(store.perfil.nome)}" autocomplete="name" autocapitalize="words" enterkeyhint="next"></div>
        <div class="field"><label class="label" for="p-qual">Qualificação técnica</label><input id="p-qual" name="qualificacao" value="${esc(store.perfil.qualificacao)}" placeholder="Engenheira Civil" enterkeyhint="next"></div>
        <div class="field"><label class="label" for="p-crea">Nº de registro no CREA/CAU<span class="req">*</span></label><input id="p-crea" name="crea" inputmode="numeric" value="${esc(store.perfil.crea)}" enterkeyhint="done"></div>
      </form>

      <h2 class="field-heading">Segurança (LGPD)</h2>
      <div class="field">
        <label class="label" for="p-lockmin">Bloqueio automático por inatividade</label>
        <select id="p-lockmin">${[5, 10, 15, 30].map((m) => `<option value="${m}" ${store.lockMin === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select>
      </div>
      <div class="doc-buttons">
        <button type="button" class="btn block" data-act="lock">${ico('lock')} Bloquear agora</button>
      </div>
      <details class="vault-details mt-12">
        <summary>Alterar PIN / frase-senha</summary>
        <form id="change-secret-form" class="vault-card" autocomplete="off">
          <div class="field"><label class="label" for="cs-old">PIN / frase-senha atual</label><input id="cs-old" type="password" autocomplete="current-password" required></div>
          <div class="field"><label class="label" for="cs-mode">Novo tipo</label>
            <select id="cs-mode"><option value="pin">PIN (6+ dígitos)</option><option value="senha">Frase-senha (8+ caracteres)</option></select></div>
          <div class="field"><label class="label" for="cs-new">Novo PIN / frase-senha</label><input id="cs-new" type="password" inputmode="numeric" autocomplete="new-password" required></div>
          <div class="field"><label class="label" for="cs-rep">Confirmar novo</label><input id="cs-rep" type="password" inputmode="numeric" autocomplete="new-password" required></div>
          <p id="cs-msg" class="muted" role="status"></p>
          <button type="submit" class="btn primary block">Atualizar segredo</button>
        </form>
      </details>

      <h2 class="field-heading">Backup criptografado</h2>
      <p id="backup-status">${backupBadgeHtml()}</p>
      <p class="muted small">Os dados (inclusive CPF/RG e fotos) ficam criptografados neste aparelho. Exporte um backup com frequência e guarde-o em local seguro: laudos e fotos originais devem ser mantidos por pelo menos 10 anos.</p>
      <div class="doc-buttons">
        <button type="button" class="btn block" data-act="export">Exportar backup criptografado (.lbd)</button>
        <form id="export-form" class="vault-card" autocomplete="off" hidden>
          <p class="muted small">O backup sai do aparelho (WhatsApp, Drive), por isso usa uma frase-senha própria, mais forte que o PIN. Ela não fica salva: sem ela o backup não abre.</p>
          <div class="field"><label class="label" for="ex-1">Frase-senha do backup (mínimo 10 caracteres)</label>
            <input id="ex-1" type="password" autocomplete="new-password" aria-describedby="ex-hint" required></div>
          <p id="ex-hint" class="help" aria-live="polite">Ex.: três ou quatro palavras que só você conheça.</p>
          <div class="field"><label class="label" for="ex-2">Confirmar frase-senha</label>
            <input id="ex-2" type="password" autocomplete="new-password" required></div>
          <button type="submit" class="btn primary block">Gerar backup</button>
        </form>
        <label class="btn block">Importar backup (.lbd ou .json)<input type="file" accept=".lbd,.json,application/json,application/octet-stream" data-act="import" hidden></label>
      </div>
      <div id="import-unlock" hidden></div>
      <p id="backup-msg" class="muted" role="status"></p>
    </main>`;

  const msg = (text) => (root.querySelector('#backup-msg').textContent = text);
  root.querySelector('#perfil-form').addEventListener('submit', (e) => e.preventDefault());
  root.querySelector('#perfil-form').addEventListener('input', async (e) => {
    store.perfil[e.target.name] = e.target.value;
    await db.putConfig('perfil', store.perfil);
    const hhmm = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setStatus(`✓ Salvo ${hhmm}`, 'ok');
  });

  root.querySelector('#p-lockmin').addEventListener('change', async (e) => {
    store.lockMin = Number(e.target.value);
    await db.putConfig('lockMin', store.lockMin);
    setStatus('✓ Salvo', 'ok');
  });
  root.querySelector('[data-act="lock"]').addEventListener('click', lockNow);

  const csMode = root.querySelector('#cs-mode');
  csMode.addEventListener('change', () => {
    const im = csMode.value === 'pin' ? 'numeric' : 'text';
    root.querySelector('#cs-new').inputMode = im;
    root.querySelector('#cs-rep').inputMode = im;
  });
  root.querySelector('#change-secret-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const csMsg = root.querySelector('#cs-msg');
    const oldS = root.querySelector('#cs-old').value;
    const newS = root.querySelector('#cs-new').value;
    const repS = root.querySelector('#cs-rep').value;
    const entrada = csMode.value;
    if (entrada === 'pin' && !/^\d{6,}$/.test(newS)) return (csMsg.textContent = 'O novo PIN deve ter pelo menos 6 dígitos.');
    if (entrada === 'senha' && newS.length < 8) return (csMsg.textContent = 'A nova frase-senha deve ter pelo menos 8 caracteres.');
    if (newS !== repS) return (csMsg.textContent = 'Os dois campos não coincidem.');
    try {
      await db.changeSecret(oldS, newS, entrada);
      e.target.reset();
      csMsg.textContent = 'PIN / frase-senha atualizado com sucesso.';
    } catch (err) {
      csMsg.textContent = err instanceof WrongSecret ? err.message : motivo(err);
    }
  });

  const exportForm = root.querySelector('#export-form');
  root.querySelector('[data-act="export"]').addEventListener('click', () => {
    exportForm.hidden = false;
    exportForm.querySelector('#ex-1').focus();
  });
  exportForm.querySelector('#ex-1').addEventListener('input', (e) => {
    const f = forcaFraseSenha(e.target.value);
    const hint = exportForm.querySelector('#ex-hint');
    hint.textContent = e.target.value ? `Força: ${f.nivel}. ${f.dica}` : 'Ex.: três ou quatro palavras que só você conheça.';
    hint.className = e.target.value && !f.ok ? 'bad-text' : 'help';
  });
  exportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const frase = exportForm.querySelector('#ex-1').value;
    const forca = forcaFraseSenha(frase);
    if (!forca.ok) return msg(forca.dica);
    if (frase !== exportForm.querySelector('#ex-2').value) return msg('As duas frases-senha não coincidem.');
    msg('Preparando backup criptografado…');
    const [vistorias, fotos, assinados] = await Promise.all([db.listVistorias(), db.allFotos(), db.allAssinados()]);
    const blob = await encryptBackup(await toBackup(store.perfil, vistorias, fotos, assinados), frase);
    exportForm.reset();
    exportForm.hidden = true;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `laudos-bp-backup-${localISODate()}.lbd` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    store.perfil.ultimoBackup = Date.now();
    await db.putConfig('perfil', store.perfil);
    root.querySelector('#backup-status').innerHTML = backupBadgeHtml();
    msg(`Backup criptografado com ${vistorias.length} vistoria(s), ${fotos.length} foto(s) e ${assinados.length} PDF(s) assinado(s) gerado.`);
  });

  const finishImport = async (text) => {
    const data = parseBackup(text);
    const existing = new Set((await db.listVistorias()).map((v) => v.id));
    const replaced = data.vistorias.filter((v) => existing.has(v.id)).length;
    await db.importAll(data);
    if (data.perfil) {
      store.perfil = data.perfil;
      root.querySelector('#p-nome').value = store.perfil.nome ?? '';
      root.querySelector('#p-qual').value = store.perfil.qualificacao ?? '';
      root.querySelector('#p-crea').value = store.perfil.crea ?? '';
    }
    store.current = null;
    root.querySelector('#import-unlock').hidden = true;
    root.querySelector('#import-unlock').innerHTML = '';
    msg(`Importado: ${data.vistorias.length} vistoria(s), ${data.fotos.length} foto(s), ${data.assinados.length} PDF(s) assinado(s)${replaced ? `; ${replaced} substituída(s)` : ''}.`);
  };

  root.querySelector('[data-act="import"]').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const unlockBox = root.querySelector('#import-unlock');
    unlockBox.hidden = true;
    unlockBox.innerHTML = '';
    try {
      const buf = await file.arrayBuffer();
      if (isEncryptedBackup(buf)) {
        const secretKind = backupSecretKind(buf);
        const secretLabel = secretKind === 'frase-backup' ? 'Frase-senha do backup' : 'PIN / frase-senha do aparelho na época';
        unlockBox.hidden = false;
        unlockBox.innerHTML = `
          <form id="import-secret-form" class="vault-card" autocomplete="off">
            <div class="field"><label class="label" for="imp-secret">${secretLabel}</label>
              <input id="imp-secret" type="password" autocomplete="off" required></div>
            <button type="submit" class="btn primary block">Desbloquear e importar</button>
          </form>`;
        unlockBox.querySelector('#import-secret-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const secret = unlockBox.querySelector('#imp-secret').value;
          try {
            msg('Decifrando backup…');
            await finishImport(await decryptBackup(buf, secret));
          } catch (err) {
            msg(err instanceof BackupError ? err.message : `Falha ao importar: ${err?.message ?? err}`);
          }
        });
        msg(secretKind === 'frase-backup' ? 'Informe a frase-senha escolhida ao exportar este backup.' : 'Backup antigo: informe o PIN ou a frase-senha do aparelho na época da exportação.');
        return;
      }
      await finishImport(new TextDecoder().decode(buf));
    } catch (err) {
      msg(err instanceof BackupError ? err.message : `Falha ao importar: ${err?.message ?? err}`);
    }
  });
}
