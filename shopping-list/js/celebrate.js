// The small party when the last item goes into the cart: drawn groceries fly up and a
// short message shows. With "reduce motion" on, only the message, without movement.
// The undo message for the tick still shows at the bottom (see actions.js).
import { t } from './i18n.js';
import { $ } from './util.js';
import { categoryIcon, CATEGORY_ICON_KEYS } from './icons.js';

const PIECES = 24;
let clearTimer = null;

export function celebrate() {
  const layer = $('celebrate');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const still = reduce || !layer.animate;

  clearTimeout(clearTimer);
  layer.innerHTML = '';
  for (let i = 0; !still && i < PIECES; i++) {
    const piece = document.createElement('span');
    piece.className = 'piece';
    piece.style.left = `${6 + Math.random() * 88}%`;
    piece.innerHTML = categoryIcon(CATEGORY_ICON_KEYS[i % CATEGORY_ICON_KEYS.length]);
    layer.appendChild(piece);
    const dx = (Math.random() - 0.5) * 180;
    const rise = 0.55 + Math.random() * 0.35; // share of the screen height
    const spin = (Math.random() - 0.5) * 720;
    piece.animate([
      { transform: 'translate(0, 0) rotate(0deg)' },
      { transform: `translate(${dx}px, calc(-${rise * 100}vh)) rotate(${spin / 2}deg)`, offset: 0.6 },
      { transform: `translate(${dx * 1.3}px, calc(-${rise * 100 - 12}vh)) rotate(${spin}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 700, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards', delay: Math.random() * 150 });
  }
  const cheer = document.createElement('div');
  cheer.className = 'cheer';
  cheer.setAttribute('role', 'status');
  cheer.textContent = t().allInCart;
  layer.appendChild(cheer);
  clearTimer = setTimeout(() => { layer.innerHTML = ''; }, 2800);
}
