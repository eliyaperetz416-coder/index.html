// PLACEHOLDER — groups need a shared server, which a local-only app doesn't have yet.
import { registerTab } from '../../core/registry.js';
import { placeholder } from '../placeholder.js';

registerTab({
  id: 'groups', label: 'groups', icon: 'groups', order: 30,
  render: (el) => placeholder(el, 'groups', 'a private circle around one habit. later.'),
});
