// Bottom sheet. openSheet({ title, body, mount(el, close) }) -> close()
import { icon } from './icons.js';
import { h } from './dom.js';

export function openSheet({ title = '', body = '', mount, onClose } = {}) {
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${h(title)}">
    <div class="grab"></div>
    <div class="sheet-head"><div class="title">${h(title)}</div>
      <button class="icon-btn" data-close aria-label="close">${icon('close')}</button></div>
    <div class="sheet-body">${body}</div></div>`;
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    bg.remove(); document.removeEventListener('keydown', onKey);
    prevFocus?.focus?.(); onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(bg);
  const el = bg.querySelector('.sheet-body');
  mount?.(el, close);
  return close;
}
