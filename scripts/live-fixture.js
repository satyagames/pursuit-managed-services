// A test's sessions with some of them live (Prompt 72): whether a session is live is on its own row, so a fixture that used to hand a rule "the
// live session's id" marks that row instead. Live until the far future, so no test depends on the hour it runs at.

/** The columns of a session that is live now. @param {string} [since] */
export const LIVE_ROW = (since = '2026-01-01T09:00:00Z') => ({ isLive: true, liveSince: since, liveUntil: '2999-12-31T23:59:59Z' });

/**
 * `sessions` with the ones named in `ids` live (a string, a list, or nothing for none); the others as they are.
 * @template {{ id: string }} S @param {S[]} sessions @param {string | string[] | null | undefined} ids @returns {S[]}
 */
export const liveAt = (sessions, ids) => {
  const live = new Set([ids ?? []].flat());
  return sessions.map((session) => (live.has(session.id) ? { ...session, ...LIVE_ROW() } : session));
};
