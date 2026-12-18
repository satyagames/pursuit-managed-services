// A participant page and its session (Prompt 72): the link that names a session (index.html?s=<sessionId>), the words of a page that shows no
// session, and when a session's day is over. Plain JS, no DOM; it reads and writes nothing (scripts/test-participant-live.js). The admin page
// makes the link with sessionLink(); the participant page reads it with sessionFromSearch().
import { isHeldLive, isLiveNow } from '../schema/live-rule.js';

/** The session a page's address names (?s=), or null. @param {string} search */
export function sessionFromSearch(search) {
  const id = (new URLSearchParams(search).get('s') ?? '').trim();
  return id && id.length <= 255 ? id : null;
}

/** The link of a session: the participant page's address, less its query and hash, with ?s=. @param {string} pageUrl @param {string} sessionId */
export const sessionLink = (pageUrl, sessionId) => `${pageUrl.split(/[?#]/)[0]}?${new URLSearchParams({ s: sessionId })}`;

/**
 * What a page that shows no session says, by why (experience.reason). It names no client and no session; with several live it lists none
 * (decision D7). `check` is whether "Check again" is offered.
 * @param {string | null | undefined} reason
 */
export function notLiveWords(reason) {
  if (reason === 'session-ended') return { title: 'This session has ended.', line: 'Thank you. Your answers are saved.', check: false };
  if (reason === 'several-live') return { title: 'Several sessions are live.', line: 'Use the link or QR code your facilitator gave you.', check: true };
  return { title: "Today's experience isn't live yet", line: 'Your facilitator will start it shortly. This page will update by itself.', check: true };
}

/**
 * Was this session left live past its day (not ended by a person)? To a guest it has ended, and the page stops looking at it: nothing brings
 * it back but a person, and then the guest opens the link again.
 * @param {{ status?: string, isLive?: boolean, liveUntil?: string | null } | null | undefined} session @param {number} now
 */
export const dayIsOver = (session, now) => isHeldLive(session) && !isLiveNow(session, now);
