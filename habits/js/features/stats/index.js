// PLACEHOLDER — owned by the "stats & year" thread. Replace this whole folder.
// Stats tab: this week %, consistency line, the year in dots, week in words.
import { registerTab } from '../../core/registry.js';
import { placeholder } from '../placeholder.js';

registerTab({
  id: 'stats', label: 'stats', icon: 'stats', order: 40,
  render: (el) => placeholder(el, 'stats', 'your whole year, in ink. coming soon.'),
});
