// Small drawn pictures: one per category (shown beside each aisle heading and in the
// celebration) and the few interface icons. Fixed strings only, never user data.
import { safeCategoryKey } from './category.js';

const CATEGORY_ICONS = {
  dairy: '<path d="M8 8.5 10 4h4l2 4.5V21H8z" fill="#fff" stroke="#2f6fb8" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 13h8v8H8z" fill="#3d7fd0"/><path d="M10 4h4" stroke="#2f6fb8" stroke-width="1.6"/>',
  bakery: '<path d="M3 16c0-7 18-7 18 0v3H3z" fill="#d9a050"/><path d="M3 16h18v3H3z" fill="#b97f35"/><path d="M8 11.5 7 14.5M12 10.5v3M16 11.5l1 3" stroke="#7a4e17" stroke-width="1.5" stroke-linecap="round"/>',
  veg: '<path d="M12 4c-2 3-6 8-6 12a6 6 0 0 0 12 0c0-4-4-9-6-12z" fill="#ef7d22"/><path d="M9 12h3M10 16h4" stroke="#c45d0c" stroke-width="1.3" stroke-linecap="round"/><path d="M12 4 9.5 1.5M12 4l2.5-2.5M12 4V1" stroke="#2e8b3e" stroke-width="1.6" stroke-linecap="round"/>',
  fruit: '<circle cx="12" cy="14" r="7.5" fill="#d9412b"/><circle cx="9" cy="11.5" r="2" fill="#fff" opacity=".35"/><path d="M12 6.5C12 4.5 13 3 14.5 2.5" stroke="#6b4a1e" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M13 6c1.5-2 4-2 5-1-1 2-3.5 2.5-5 1z" fill="#2e8b3e"/>',
  meat: '<ellipse cx="10" cy="10" rx="7" ry="6" fill="#c46a3f" transform="rotate(-35 10 10)"/><ellipse cx="9" cy="9" rx="3" ry="2" fill="#d98a5f" transform="rotate(-35 9 9)"/><path d="m14.5 14.5 4.5 4.5" stroke="#f1e6d0" stroke-width="3" stroke-linecap="round"/><circle cx="19.5" cy="19.5" r="2.1" fill="#f1e6d0"/>',
  frozen: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" stroke="#3a9ad9" stroke-width="2" stroke-linecap="round"/><path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5" stroke="#3a9ad9" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  pantry: '<path d="M7 4h10v3H7z" fill="#9a8418"/><path d="M6.5 7h11l.5 2v10.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5V9z" fill="#f4efd6" stroke="#9a8418" stroke-width="1.4" stroke-linejoin="round"/><path d="M6.6 12h10.8v6.5H6.6z" fill="#e0a43a"/><path d="M9 14h6" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".7"/>',
  care: '<path d="M10 2h4v3h-4z" fill="#c2408a"/><path d="M14 3h3" stroke="#c2408a" stroke-width="1.6" stroke-linecap="round"/><path d="M8.5 7.5c0-1.4 1-2.5 2.4-2.5h2.2c1.4 0 2.4 1.1 2.4 2.5V20a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 20z" fill="#f9d7ea" stroke="#c2408a" stroke-width="1.4"/><path d="M8.6 12h6.8v5H8.6z" fill="#e778b4"/>',
  snacks: '<rect x="4" y="5" width="16" height="14" rx="2" fill="#7a3f1d"/><path d="M4 9.7h16M4 14.3h16M9.3 5v14M14.7 5v14" stroke="#5a2b10" stroke-width="1.2"/><path d="M4 5h9l-9 9z" fill="#d9412b" opacity=".9"/>',
  drinks: '<path d="M9 2h6v3l2 3v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l2-3z" fill="#bfe3f2" stroke="#2f8fc0" stroke-width="1.4" stroke-linejoin="round"/><path d="M7 12h10v5H7z" fill="#2f8fc0"/><path d="M9 2h6" stroke="#1f6f99" stroke-width="2"/>',
  baking: '<path d="M6 9h12l-1 12H7z" fill="#f3ead8" stroke="#a07a3a" stroke-width="1.4" stroke-linejoin="round"/><path d="M6 9c1-3 3-4 6-4s5 1 6 4" fill="#fffaf0" stroke="#a07a3a" stroke-width="1.4"/><path d="M8.5 14h7" stroke="#a07a3a" stroke-width="1.4" stroke-linecap="round"/>',
  clean: '<circle cx="9" cy="14" r="6" fill="#d7cbf7" stroke="#7a5fd0" stroke-width="1.4"/><circle cx="17" cy="7.5" r="3.8" fill="#ebe4fc" stroke="#7a5fd0" stroke-width="1.4"/><circle cx="7" cy="12" r="1.5" fill="#fff"/>',
  other: '<path d="M5 9h14l-1.2 12H6.2z" fill="#3f9b4a"/><path d="M9 9V7a3 3 0 0 1 6 0v2" fill="none" stroke="#2a6b33" stroke-width="1.6"/>',
};

export function categoryIcon(catKey) {
  return `<svg class="cat-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${CATEGORY_ICONS[safeCategoryKey(catKey)]}</svg>`;
}

export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICONS);

// Interface icons: one stroke weight, drawn in the current text colour.
const UI = {
  lists: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.2 4L19 7"/>',
  templates: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
};

export function uiIcon(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${UI[name] || ''}</svg>`;
}
