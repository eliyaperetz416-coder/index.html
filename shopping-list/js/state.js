// The app's shared, mutable state. Modules read and write these fields directly.
export const state = {
  lang: localStorage.getItem('appLang') || 'he',
  theme: localStorage.getItem('appTheme') || 'auto', // 'auto' follows the phone

  // Shared-list state (backed by Firestore once signed in)
  user: null,                 // Firebase auth user object
  lists: [],                  // [{id, name, code, ownerUid, members}]
  activeListId: localStorage.getItem('activeListId') || null,
  items: [],                  // items of the active list, from lists/{id}/items
  purchaseHistory: [],        // recent purchases of the active list, from lists/{id}/history
  // Keep the screen on while the app is open (was part of the old "shopping mode").
  keepAwake: (localStorage.getItem('keepAwake') ?? localStorage.getItem('shoppingMode')) === '1',
  justTicked: null,           // the item ticked a moment ago (its circle pops once)
  statsPeriod: localStorage.getItem('statsPeriod') === 'month' ? 'month' : 'week',
  collapsed: new Set(),       // aisle groups folded away by a tap on their heading
  templates: [],              // saved templates of the active list, from lists/{id}/templates
  pendingListId: null,        // a list just created or joined, before "my lists" includes it
};
