import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

export function placeholder(el, title, line) {
  el.innerHTML = `<div class="screen"><div class="eyebrow">the</div><h1 class="display">${h(title)}</h1>
    <div class="empty card" style="margin-top:22px">${icon(title === 'plan' ? 'plan' : title === 'stats' ? 'stats' : 'groups', 'muted')}
    <p style="margin:12px 0 0">${h(line)}</p></div></div>`;
}
