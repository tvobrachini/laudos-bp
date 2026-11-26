import * as db from './db.js';
import { refreshDocState } from './docstate.js';
import { store } from './state.js';
import { motivo, toast } from './ui.js';

let saveTimer = null;

export function setStatus(text, state = '') {
  store.saveStatus = text;
  store.saveState = state;
  const el = document.getElementById('save-status');
  if (!el) return;
  el.textContent = text;
  el.className = `save ${state}`.trim();
}

export function scheduleSave(rec) {
  store.pending = rec;
  setStatus('Salvando…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 350);
}

export async function flushSave() {
  clearTimeout(saveTimer);
  const rec = store.pending;
  store.pending = null;
  if (!rec) return;
  rec.updatedAt = Date.now();
  try {
    await db.putVistoria(rec);
    const hhmm = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setStatus(`✓ Salvo ${hhmm}`, 'ok');
    if (rec === store.current) await refreshDocState({ announce: true });
  } catch (err) {
    setStatus('! Não salvo · tentar', 'bad');
    toast(`Não foi possível salvar: ${motivo(err)}. Exporte um backup.`);
  }
}
