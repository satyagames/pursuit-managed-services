// Results' one Hide names switch (Prompt 21, Phase 6; decision B), kept while this page is open: every view of Results and its exports, and since
// Prompt 76 a client's Session results, read and turn this one value, so turning it on in one place hides names in the other too. A role without
// results.names never sees a guest's name, whatever the switch says; the PIN's legacy admin does. Plain JS, no DOM, no request: ResultsTab.svelte
// and ClientResults.svelte hold a copy in their state for the screen and write it back here (scripts/test-admin-results.js).

import { canView } from '../access/can.js';
import { HIDE_NAMES_BY_DEFAULT } from '../results/metric-words.js';

let switched = HIDE_NAMES_BY_DEFAULT;

/** The switch as it was last turned on this page. */
export const switchedHidden = () => switched;
/** The switch turned. @param {boolean} on */
export const keepHidden = (on) => { switched = Boolean(on); };
/** Whether the role may see names at all (results.names, anywhere). @param {any} access */
export const mayNameFor = (access) => !access || canView(access, 'results.names', {});
