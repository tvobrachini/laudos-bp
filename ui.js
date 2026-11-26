
export const $app = document.getElementById('app');
export const $print = document.getElementById('print-root');

export const ico = (name, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="icons.svg#${name}"/></svg>`;

export const motivo = (err) => (err?.name === 'QuotaExceededError' ? 'armazenamento do aparelho cheio' : err?.message ?? String(err));
export const pendencias = (n) => `${n} pendência${n > 1 ? 's' : ''}`;

export function toast(msg, { onUndo, duration = onUndo ? 8000 : 6000 } = {}) {
  const el = Object.assign(document.createElement('div'), { className: 'toast', role: 'alert' });
  const span = Object.assign(document.createElement('span'), { className: 'grow', textContent: msg });
  el.append(span);
  if (onUndo) {
    const undo = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-undo', textContent: 'Desfazer' });
    undo.addEventListener('click', () => { clearTimeout(t); el.remove(); onUndo(); });
    el.append(undo);
  }
  const x = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-x', ariaLabel: 'Fechar aviso', textContent: '✕' });
  x.addEventListener('click', () => { clearTimeout(t); el.remove(); });
  el.append(x);
  document.body.append(el);
  const t = setTimeout(() => el.remove(), duration);
}
