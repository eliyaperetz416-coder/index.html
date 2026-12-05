// PLACEHOLDER — owned by the "Plan" thread. Replace this whole folder.
// Plan tab: day view (to scale, past hours shaded), week, month; tasks with start times that can link to habits.
import { registerTab } from '../../core/registry.js';
import { placeholder } from '../placeholder.js';

registerTab({
  id: 'plan', label: 'plan', icon: 'plan', order: 20,
  render: (el) => placeholder(el, 'plan', 'your day, drawn to scale. coming soon.'),
});
