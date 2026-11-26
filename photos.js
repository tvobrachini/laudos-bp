import * as db from './db.js';
import { AMBIENTES } from './schema.js';
import { esc, sha256Hex, uid, dataHora } from './util.js';
import { commit, rerender } from './router.js';
import { flushSave, scheduleSave, setStatus } from './save.js';
import { store, photoUrls } from './state.js';
import { ico, motivo, toast } from './ui.js';

export const pendingPhotoDeletes = new Map(); // id -> { foto, index, timer }

export function removePhotoWithUndo(id) {
  document.getElementById('photo-viewer')?.close();
  const idx = (store.current.fotos ?? []).findIndex((f) => f.id === id);
  if (idx < 0) return;
  const [foto] = store.current.fotos.splice(idx, 1);
  scheduleSave(store.current);
  rerender();
  const timer = setTimeout(async () => {
    pendingPhotoDeletes.delete(id);
    URL.revokeObjectURL(photoUrls.get(id));
    photoUrls.delete(id);
    await db.deleteFoto(id).catch(() => {});
  }, 8000);
  pendingPhotoDeletes.set(id, { foto, idx, timer });
  toast('Foto removida.', {
    onUndo: () => {
      const entry = pendingPhotoDeletes.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingPhotoDeletes.delete(id);
      store.current.fotos.splice(Math.min(entry.idx, store.current.fotos.length), 0, entry.foto);
      commit();
    },
  });
}

export function openPhotoViewer(id) {
  const f = (store.current.fotos ?? []).find((p) => p.id === id);
  const dlg = document.getElementById('photo-viewer');
  const body = document.getElementById('pv-body');
  if (!f || !dlg || !body) return;
  const rooms = [...new Set([...AMBIENTES, ...(store.current.fotos ?? []).map((p) => p.ambiente)])];
  body.innerHTML = `
    <img class="viewer-img" src="${esc(photoUrls.get(f.id))}" alt="${esc(f.ambiente)}">
    <p class="muted small m-0 mb-12">${dataHora(f.takenAt)} · ${f.lat != null ? `GPS ${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}` : 'sem GPS'}</p>
    <div class="field"><label class="label" for="pv-cap">Legenda</label><input id="pv-cap" type="text" value="${esc(f.legenda ?? '')}" placeholder="Ex.: Fissura na viga V2"></div>
    <div class="field"><label class="label" for="pv-room">Ambiente</label>
      <select id="pv-room">${rooms.map((r) => `<option ${r === f.ambiente ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
    <button type="button" class="btn danger block" data-act="remove-photo" data-id="${esc(f.id)}">${ico('trash')} Excluir foto</button>`;
  body.querySelector('#pv-cap').addEventListener('input', (e) => { f.legenda = e.target.value; scheduleSave(store.current); });
  body.querySelector('#pv-room').addEventListener('change', (e) => {
    f.ambiente = e.target.value;
    scheduleSave(store.current);
    dlg.close();
    rerender();
  });
  dlg.showModal();
}

export const roomBottomBar = (room) => `
  <footer class="bottombar">
    <label class="btn">${ico('gallery')} Galeria<input type="file" accept="image/*" multiple data-photo="amb" data-ambiente="${esc(room)}" data-origem="galeria" hidden></label>
    <label class="btn primary">${ico('camera')} Fotografar<input type="file" accept="image/*" capture="environment" data-photo="amb" data-ambiente="${esc(room)}" data-origem="camera" hidden></label>
  </footer>`;

export function photoStrip(tag, titulo, compact = false) {
  const fotos = (store.current.fotos ?? []).filter((f) => f.tag === tag);
  return `<div class="photo-strip">
    <label class="chip add">${ico('camera', 'ico-sm')} + Foto${compact ? '' : ` ${esc(titulo)}`}<input type="file" accept="image/*" capture="environment" data-photo="${esc(tag)}" data-ambiente="${esc(titulo)}" data-origem="camera" hidden></label>
    ${fotos.map((f) => `<button type="button" class="thumb-btn" data-act="open-photo" data-id="${esc(f.id)}" aria-label="Abrir foto ${esc(f.ambiente)}"><img src="${esc(photoUrls.get(f.id))}" alt="${esc(f.ambiente)}" class="thumb"></button>`).join('')}
  </div>`;
}

async function compress(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * scale), height: Math.round(bmp.height * scale) });
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.72));
}

const cameraPosition = (origem) =>
  new Promise((resolve) => {
    if (origem !== 'camera' || !navigator.geolocation) return resolve(null);
    // The first call can sit behind the permission prompt, where `timeout` does
    // not run. A fix obtained much later would not be where the photo was taken.
    setTimeout(() => resolve(null), 20_000);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });

export async function onPhotoPick(e) {
  const t = e.target;
  if (!t.dataset.photo || !t.files?.length) return;
  const v = store.current; // the record these photos belong to, even if the engineer moves on
  const files = [...t.files];
  t.value = '';
  const tag = t.dataset.photo;
  const ambiente = t.dataset.ambiente || store.view.room || 'Outro';
  setStatus('Processando foto…');
  const posPromise = cameraPosition(t.dataset.origem);
  const processed = [];
  const falhas = [];
  for (const file of files) {
    try {
      const [display, sha256] = await Promise.all([compress(file), sha256Hex(file)]);
      processed.push({ file, display, sha256 });
    } catch (err) {
      falhas.push(`${file.name} (${err?.name === 'QuotaExceededError' ? motivo(err) : 'formato não suportado'})`);
    }
  }
  const added = [];
  for (const item of processed) {
    try {
      const id = uid();
      await db.putFoto({ id, vistoriaId: v.id, original: item.file, display: item.display });
      photoUrls.set(id, URL.createObjectURL(item.display));
      const meta = { id, tag, ambiente, origem: t.dataset.origem, takenAt: item.file.lastModified || Date.now(), sha256: item.sha256 };
      (v.fotos ??= []).push(meta);
      added.push(meta);
    } catch (err) {
      falhas.push(`${item.file.name} (${motivo(err)})`);
    }
  }
  if (falhas.length) toast(`Não foi possível adicionar: ${falhas.join(', ')}. No iPhone, use Ajustes › Câmera › Formatos › Mais Compatível.`);
  if (store.current === v) {
    scheduleSave(v);
    await flushSave();
    rerender();
  } else {
    // The engineer left this inspection while the photos were processed.
    v.updatedAt = Date.now();
    await db.putVistoria(v).catch((err) => toast(`Não foi possível salvar as fotos: ${motivo(err)}.`));
  }

  // The photo is saved without waiting for GPS; the coordinates join it when they arrive.
  const where = await posPromise;
  if (!where || !added.length || store.current !== v) return;
  for (const meta of added) Object.assign(meta, where);
  scheduleSave(v);
}
