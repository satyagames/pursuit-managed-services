// The one safety pattern every delete on Setup goes through (Prompt 50, Phase B), as plain rules: a preview that only reads; the backup a delete needs
// (required for a client or for more than one session, a nudge for one session: decision 3); the exact phrase the person types; the recheck just before
// writing (a run that finds other numbers stops and shows them); a paced run that can be stopped and run again, deleting only what is left; and the
// report. setup/DestructiveAction.svelte draws it; the tools hand it a preview and a run. Who may use the Manage tools at all is here too (decision 2:
// a site owner). No DOM, no request (scripts/test-setup-destructive.js). Only the Setup page imports it.

/** The danger zone's words. */
export const DANGER = Object.freeze({
  heading: 'Deletes data for good',
  line: 'There is no undo. Take a backup first.',
  nudge: 'Download a backup first.',
  required: 'Download a backup first. This delete needs one, taken in this visit.',
});

/** The phrase that clears the live session. */
export const CLEAR_LIVE_PHRASE = 'CLEAR LIVE SESSION';

const plural = (/** @type {number} */ count, /** @type {string} */ one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** The phrase that deletes `count` sessions: "DELETE 3 SESSIONS". @param {number} count */
export const sessionsPhrase = (count) => `DELETE ${count} SESSION${count === 1 ? '' : 'S'}`;
/** The button that deletes them: "Delete 3 sessions". @param {number} count */
export const deleteLabel = (count) => `Delete ${plural(count, 'session')}`;

/**
 * What a sessions preview counts, in words: "3 sessions: 41 answers, 6 iPads, 120 guest codes, 14 pictures".
 * @param {{ sessions: number, answers: number, ipads: number, codes: number, pictures: number }} totals
 */
export const previewWords = ({ sessions, answers, ipads, codes, pictures }) =>
  `${plural(sessions, 'session')}: ${plural(answers, 'answer')}, ${plural(ipads, 'iPad')}, ${plural(codes, 'guest code')}, ${plural(pictures, 'picture')}`;

/** Progress as a number: "12 of 40". @param {{ done: number, total: number }} step */
export const progressWords = ({ done, total }) => `${done} of ${total}`;

/** Whether `typed` is the phrase: exactly, case and spaces included. A tool with no phrase needs none. @param {string} typed @param {string | null} phrase */
export const phraseMatches = (typed, phrase) => phrase === null || typed === phrase;

/**
 * The backup a tool needs: 'required' (its button stays off until a backup was downloaded in this visit), 'nudge' (a line and a link) or 'none' (it
 * deletes nothing).
 * @param {{ kind: 'sessions' | 'client' | 'orphans' | 'expire' | 'clear-live', count: number }} tool
 * @returns {'required' | 'nudge' | 'none'}
 */
export function backupRule({ kind, count }) {
  if (kind === 'expire' || kind === 'clear-live') return 'none';
  if (kind === 'client' || (kind === 'sessions' && count > 1)) return 'required';
  return 'nudge';
}

/** @typedef {{ count: number, words: string, refused: string }} Preview */

/**
 * Whether the button may run now, and if not, why in words (the button's description says it).
 * @param {{ preview: Preview | null, typed: string, phrase: string | null, backup: 'required' | 'nudge' | 'none', backupTaken: boolean, running: boolean }} at
 * @returns {{ allowed: boolean, why: string }}
 */
export function gate({ preview, typed, phrase, backup, backupTaken, running }) {
  const no = (/** @type {string} */ why) => ({ allowed: false, why });
  if (running) return no('Running.');
  if (!preview) return no('Show what would go first.');
  if (preview.refused) return no(preview.refused);
  if (preview.count === 0) return no('There is nothing to do.');
  if (backup === 'required' && !backupTaken) return no(DANGER.required);
  if (!phraseMatches(typed, phrase)) return no(`Type ${phrase} to go on.`);
  return { allowed: true, why: '' };
}

/**
 * @typedef {{ step: 'idle' | 'previewing' | 'ready' | 'running' | 'done' | 'stopped' | 'refused' | 'failed', preview: Preview | null, typed: string,
 *   progress: { done: number, total: number } | null, words: string }} State
 */

/** The start: nothing read, nothing typed. @returns {State} */
export const initial = () => ({ step: 'idle', preview: null, typed: '', progress: null, words: '' });

/**
 * The next state. Events: preview (read what would go; from the start, or again after a stop or a refusal: it then counts only what is left),
 * previewed { preview }, type { typed }, run, progress { done, total }, finished { outcome: { state: 'done' | 'stopped' | 'refused' | 'changed',
 * words, preview? } } ('changed': the recheck found other numbers, shown as the new preview, and the phrase is typed again), failed { words }.
 * @param {State} state @param {any} event @returns {State}
 */
export function next(state, event) {
  switch (event.type) {
    case 'preview': return { ...initial(), step: 'previewing' };
    case 'previewed': return { ...state, step: 'ready', preview: event.preview, typed: '', words: '' };
    case 'type': return { ...state, typed: String(event.typed ?? '') };
    case 'run': return { ...state, step: 'running', progress: null, words: '' };
    case 'progress': return { ...state, progress: { done: event.done, total: event.total } };
    case 'finished': {
      const { outcome } = event;
      if (outcome.state === 'changed') return { ...state, step: 'ready', preview: outcome.preview ?? state.preview, typed: '', progress: null, words: outcome.words };
      return { ...state, step: outcome.state, words: outcome.words };
    }
    case 'failed': return { ...initial(), step: 'failed', words: event.words };
    default: return state;
  }
}

/**
 * Who may use the Manage tools (decision 2): a site owner. On the local server nobody is signed in and the data is the developer's own: allowed. Not
 * known yet (the access lists are not read on this site): allowed to read, and the first Manage read asks first.
 * @param {{ local: boolean, owner: boolean | null }} at
 */
export function manageGate({ local, owner }) {
  if (local || owner === true) return { allowed: true, known: true, words: '' };
  if (owner === false) return { allowed: false, known: true, words: 'Ask a site owner. These tools delete data.' };
  return { allowed: true, known: false, words: '' };
}
