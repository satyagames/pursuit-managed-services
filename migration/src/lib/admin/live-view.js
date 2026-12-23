// What the Live display works out for itself before it draws: the client's look, which question full screen shows and where Previous and Next take it, the type
// size a window asks for, which keys move it, the heading over the question, the notice of answers that could not be read, and the words of a
// session in the picker, and (Prompt 51, Phase D) the display's other words. Plain JS with JSDoc and no DOM or Svelte (scripts/test-live-view.js). Phase 17
// moved these out of LiveDisplay.svelte unchanged; reading, full screen and the exports are lib/admin/live-state.svelte.ts. Reads nothing and writes nothing.

import { heldLive } from './today-sessions.js';
import { isLiveNow } from '../schema/live-rule.js';
import { embeddedAssetUrl } from '../brand/assets.js';
import { masterColours } from '../brand/legacy-colours.js';
import { withoutRetiredLogo } from '../brand/retired-logos.js';
import { answersFrom } from '../results/chart-answers.js';
import { sessionTitle } from '../access/people.js';
import { longDay } from './admin-results.js';
import { namesByVisit, unreadableNotice, wallUnreadableNotice } from '../results/unreadable.js';

/**
 * The client's colours as the Master screen has always taken them: the stored theme's when it has one, the older fields otherwise; its name
 * (else `fallbackName`, the product's) and its logo (none when it is blank or retired).
 * @param {Record<string, unknown> | null} client @param {string} fallbackName
 * @returns {{ name: string, logoUrl: string | null, primary: string, secondary: string }}
 */
export function liveBrand(client, fallbackName) {
  const colours = masterColours(client);
  return {
    name: (typeof client?.name === 'string' && client.name.trim()) || fallbackName,
    logoUrl: embeddedAssetUrl(typeof client?.logoUrl === 'string' && client.logoUrl.trim() ? withoutRetiredLogo(client.logoUrl.trim()) : null),
    primary: colours.primaryColor ?? '#0f172a', /* data colour: the stand-in for a client with no primary colour */
    secondary: colours.secondaryColor ?? '#64748b', /* data colour: the stand-in for a client with no secondary colour */
  };
}

/**
 * The place of the question full screen shows: the one with `shownId`, else `shownAt` kept inside the list (a question that has gone).
 * @param {{ id: string }[]} questions @param {string} shownId @param {number} shownAt
 */
export function shownIndex(questions, shownId, shownAt) {
  const found = questions.findIndex((question) => question.id === shownId);
  return found >= 0 ? found : Math.min(shownAt, Math.max(0, questions.length - 1));
}

/** The place one step on (1) or back (-1) from `at`, round again at either end. @param {number} at @param {number} step @param {number} count */
export const stepFrom = (at, step, count) => (at + step + count) % count;

/** Larger type for a projector: 1.2 on a laptop, up to 2.4 on a wide screen. @param {number} width the window's inner width */
export const presentScaleFor = (width) => Math.round(Math.min(2.4, Math.max(1.2, width / 1000)) * 20) / 20;

/**
 * The step a key asks of full screen: the right arrow 1, the left arrow -1, with no modifier held; null for anything else.
 * @param {{ key: string, altKey: boolean, ctrlKey: boolean, metaKey: boolean, shiftKey: boolean }} event
 */
export const pagerStep = (event) => ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  ? (event.key === 'ArrowRight' ? 1 : -1) : null);

/** The title of the activity a question is in, or ''. @param {{ title: string, questions: { id: string }[] }[]} sections @param {string | undefined} questionId */
export const sectionTitleOf = (sections, questionId) => sections.find((section) => section.questions.some((question) => question.id === questionId))?.title ?? '';

/**
 * Who, if some saved answers could not be read: by the name on their visit, else the visit id. On the wall, how many and nothing else. '' when
 * every answer was read.
 * @param {{ unreadable?: { id: string, reason: string }[], tracks: { id: string, participantName?: string | null }[] } | null} results
 * @param {boolean} wall
 */
export function unreadableText(results, wall) {
  if (!results || !(results.unreadable ?? []).length) return '';
  if (wall) return wallUnreadableNotice(results.unreadable?.length ?? 0);
  return unreadableNotice(results.unreadable, namesByVisit(results.tracks.map((track) => ({ id: track.id, name: track.participantName ?? '' }))));
}

/**
 * A session's button in the picker: its client's name (else its client id), its date and its status.
 * @param {{ clientId: string, date?: string, status?: string }} session @param {{ id: string, name: string }[]} clients
 */
export const sessionLabel = (session, clients) => `${clients.find((client) => client.id === session.clientId)?.name ?? session.clientId} · ${session.date ?? ''} · ${session.status ?? ''}`;

/**
 * The producer's card of the confidence check (Phase 20): how many guests have given Before and After, of those who joined, and each as a
 * share for its bar. Counts only: no name and no score. Null when the session does not ask the check.
 * @param {{ measured?: boolean, guests: number, answeredBefore: number, answeredAfter: number } | null | undefined} check
 */
export function checkProgress(check) {
  if (!check?.measured) return null;
  const share = (count) => (check.guests > 0 ? Math.min(100, (count / check.guests) * 100) : 0);
  return {
    guests: check.guests,
    before: { count: check.answeredBefore, percent: share(check.answeredBefore) },
    after: { count: check.answeredAfter, percent: share(check.answeredAfter) },
  };
}

/** What the display says while it reads, when the session has gone, when its first read failed, and when a later read failed while it shows. */
export const LIVE_WORDS = {
  loading: 'Loading results...',
  missing: 'That session no longer exists.',
  failed: 'Could not load results. Check your connection and retry.',
  lost: 'Connection lost. Retrying...',
};

/** The picker's line when several sessions are live (Prompt 72): the display is one session's, so the person chooses which. */
export const SEVERAL_LIVE = 'Several sessions are live. Choose one.';

/**
 * (Prompt 72) The Live display opened without a session: `open` is the one session that is live now, when there is exactly one; `choose` the
 * sessions live now, the latest started first, when there are several; neither when nothing is live (the picker then lists every session).
 * @param {any[]} liveRows the sessions marked live, as read @param {number} now
 * @returns {{ open: string | null, choose: any[] }}
 */
export function liveChoice(liveRows, now) {
  const live = heldLive(liveRows).filter((session) => isLiveNow(session, now));
  return { open: live.length === 1 ? live[0].id : null, choose: live.length > 1 ? live : [] };
}

/** The picker, when nothing is live: whether there is a session to choose. @param {number} count */
export const pickerMessage = (count) => (count ? 'Nothing is live. Choose a session.' : 'There are no sessions yet.');

/**
 * "48 answers from 6 iPads · updated 11:59:18" once results are read, else what the page is doing.
 * @param {boolean} read @param {{ answers: number, visits: number }} answered @param {string} updated @param {string} message
 */
export const metaLineOf = (read, answered, updated, message) => (read ? `${answersFrom(answered)} · updated ${updated}` : message);

/**
 * The breadcrumb's session (Prompt 34: "Results › Kroger · 2026-09-18 › Live"): its client and its date, else Session before it is read.
 * @param {boolean} held @param {string} name @param {string | undefined} date
 */
export const crumbLabelOf = (held, name, date) => (held ? [name, date].filter(Boolean).join(' · ') : 'Session');

/**
 * The wall's heading in full screen (Prompt 60, design page 57): the session's title, and under it its client and its day; a session with no
 * title of its own is headed by its client. Live results until the session is read.
 * @param {{ id?: string, title?: string, date?: string } | null | undefined} session @param {string} clientName
 */
export function wallHeadingOf(session, clientName) {
  const title = sessionTitle(session);
  const name = String(clientName ?? '').trim();
  if (!session || !(title || name)) return { title: 'Live results', line: '' };
  return { title: title || name, line: [title ? name : '', longDay(session.date)].filter(Boolean).join(' · ') };
}

/** The client's name the summary CSV is named by (Phase 13): the one the display holds, trimmed; '' when it holds none. @param {any} client (its stored row) */
export const csvClientName = (client) => (typeof client?.name === 'string' ? client.name.trim() : '');

/** What an export that failed says. @param {unknown} cause */
export const exportFailedText = (cause) => `Export failed: ${cause instanceof Error ? cause.message : 'Unknown error.'}`;

/**
 * The toolbar above the wall (Display options and Download) is drawn on the page, and not in full screen, where the wall is all there is (Prompt 78,
 * Phase 3). @param {boolean} presenting
 */
export const toolbarShown = (presenting) => !presenting;
