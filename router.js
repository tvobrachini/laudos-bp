import * as db from './db.js';
import { visibleSteps } from './rules.js';
import { refreshDocState } from './docstate.js';
import { flushSave, scheduleSave } from './save.js';
import { store, photoUrls } from './state.js';
import { $app } from './ui.js';

let VIEWS = {};
export const registerViews = (views) => { VIEWS = views; };

function parseHash() {
  const [rawPath, qs] = location.hash.replace(/^#\/?/, '').split('?');
  const params = new URLSearchParams(qs ?? '');
  const focus = params.get('f') || null;
  const [kind, id, a, b] = rawPath.split('/');
  if (kind === 'perfil') return { kind: 'perfil', focus };
  if (kind === 'v' && id) {
    if (a === 'doc') return { kind: 'docs', id, which: b };
    if (a === 'fotos' && b) return { kind: 'step', id, step: 'fotos', room: decodeURIComponent(b), focus };
    return { kind: 'step', id, step: a, focus };
  }
  return { kind: 'home' };
}

async function loadVistoria(id) {
  if (store.current?.id === id) return store.current;
  photoUrls.forEach((url) => URL.revokeObjectURL(url));
  photoUrls.clear();
  store.current = (await db.getVistoria(id)) ?? null;
  store.assinados = store.current ? await db.assinadosOf(id) : [];
  if (store.current) for (const f of await db.fotosOf(id)) photoUrls.set(f.id, URL.createObjectURL(f.display));
  return store.current;
}

export async function route({ keepScroll = false } = {}) {
  if (db.isLocked()) return;
  await flushSave();
  store.view = parseHash();
  document.title = 'Laudos BP';
  if (store.view.id && !(await loadVistoria(store.view.id))) return (location.hash = '#/');
  if (store.view.id) await refreshDocState();
  if (store.view.kind === 'step') {
    const steps = visibleSteps(store.current);
    if (!steps.some((s) => s.key === store.view.step)) store.view.step = steps[0].key;
    if (!store.current.visited?.[store.view.step] || store.current.lastStep !== store.view.step) {
      store.current.visited = { ...(store.current.visited ?? {}), [store.view.step]: true };
      store.current.lastStep = store.view.step;
      await db.putVistoria(store.current);
    }
  }
  const y = scrollY;
  const root = document.createElement('div');
  VIEWS[store.view.kind](root);
  $app.replaceChildren(root);
  if (store.view.focus) {
    const target = root.querySelector(`[name="${CSS.escape(store.view.focus)}"], [data-path="${CSS.escape(store.view.focus)}"]`);
    if (target) {
      const sys = target.closest('details.acc-sys');
      if (sys) sys.open = true;
      target.scrollIntoView({ block: 'center' });
      target.focus({ preventScroll: true });
      return;
    }
  }
  scrollTo(0, keepScroll ? y : 0);
}

export const rerender = () => route({ keepScroll: true });

export function commit() {
  scheduleSave(store.current);
  rerender();
}
