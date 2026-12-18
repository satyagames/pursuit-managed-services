// Today's "Live now" panel and the limit's words (Prompt 72): every session that is live, or was left open, as one card each, whatever day the
// page shows. Plain JS with no DOM (scripts/test-live-now.js). The cards come from the rows Today already holds and the one read of their
// tracks (lib/admin/admin-today.js countsBySession): drawing the panel costs no request, and its refresh is Today's one batch.
import { heldLive, sessionName, statusOf } from './today-sessions.js';
import { sinceText } from './today-view.js';

/** How many cards the panel draws before "Show all (N)". */
export const LIVE_SHOWN = 6;

/** "1 participant", "12 participants". @param {number} count */
export const participantsWords = (count) => `${count} participant${count === 1 ? '' : 's'}`;

/** The limit's words, as Go live says them at the limit (the data layer refuses with the same sentence: lib/data/records.js). @param {number} limit */
export const capWords = (limit) => `The limit of ${limit} live sessions is reached. End one first, or ask a Super admin to raise the limit in Setup.`;

/**
 * The panel's cards: the sessions the person may see that are live now, the latest started first, then those left open (started on an earlier
 * day and never ended; they take no guests and nothing ends them but End). Each says its client, its title, since when and how many joined;
 * `mayRun` says whether this person may end it.
 * @param {{ sessions: any[], counts?: Record<string, number>, nameOf: (clientId: string) => string, today: string, now?: number,
 *   maySee?: (place: object) => boolean, mayRun?: (place: object) => boolean }} input
 */
export function liveCards({ sessions, counts = {}, nameOf, today, now = Date.now(), maySee = () => true, mayRun = () => true }) {
  const place = (session) => ({ clientId: session.clientId, sessionId: session.id, date: session.date });
  const cards = heldLive(sessions).filter((session) => maySee(place(session))).map((session) => {
    const leftOpen = statusOf(session, today, now) !== 'live';
    const joined = counts[session.id] ?? 0;
    return {
      session, id: session.id, clientName: nameOf(session.clientId), title: sessionName(session, nameOf(session.clientId)), leftOpen,
      state: leftOpen ? 'Left open' : 'Live',
      since: `since ${sinceText(session.liveSince ?? null, today)}`,
      participants: joined, joined: participantsWords(joined), mayEnd: mayRun(place(session)),
    };
  });
  return [...cards.filter((card) => !card.leftOpen), ...cards.filter((card) => card.leftOpen)];
}

/** The cards drawn: all of them when asked or when there are LIVE_SHOWN or fewer, else the first LIVE_SHOWN; `more` is the button's words or ''. */
export function shownCards(cards, all = false) {
  const whole = all || cards.length <= LIVE_SHOWN;
  return { cards: whole ? cards : cards.slice(0, LIVE_SHOWN), more: whole ? '' : `Show all (${cards.length})` };
}

/**
 * Why Go live is refused at the limit, or '': the sessions live now (left open ones do not count, as the data layer counts) are as many as the
 * limit and the selected one is not among them.
 * @param {{ sessions: any[], limit: number, targetId?: string, today: string, now?: number }} input
 */
export function atCap({ sessions, limit, targetId = '', today, now = Date.now() }) {
  const live = heldLive(sessions).filter((session) => statusOf(session, today, now) === 'live');
  return live.length >= limit && !live.some((session) => session.id === targetId) ? capWords(limit) : '';
}
