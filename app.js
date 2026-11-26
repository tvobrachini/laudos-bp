import * as db from './db.js';
import { lockView, openApp } from './lock.js';
import { registerViews, route } from './router.js';
import { homeView } from './views/home.js';
import { stepView } from './views/step.js';
import { docsView } from './views/docs.js';
import { perfilView } from './views/perfil.js';

registerViews({ home: homeView, step: stepView, docs: docsView, perfil: perfilView });
addEventListener('hashchange', () => route());


// ---------- boot ----------
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const vs = await db.vaultState();
if (vs.state === 'unlocked') await openApp();
else lockView(vs);
