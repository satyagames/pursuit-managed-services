// The one rule for "live" (Prompt 72, the owner, 18 Dec 2026): several sessions can be live together, and live is a property of the session's
// own row (PMSClientSessions.IsLive, LiveSince, LiveUntil), never a pointer. All three pages ask here and nowhere else. Plain JS, no DOM, reads
// and writes nothing (scripts/test-multi-live.js). `now` is a time in milliseconds: the server's where a page has it (dataService.serverNow),
// else the device's.

/**
 * Is this session live now? Not ended, IsLive, and now before LiveUntil. A session with no readable LiveUntil is not live.
 * @param {{ status?: string, isLive?: boolean, liveUntil?: string | null } | null | undefined} session @param {number} now
 */
export const isLiveNow = (session, now) => session?.status !== 'completed' && session?.isLive === true && now < Date.parse(session.liveUntil ?? '');

/**
 * Is this session still marked live: live now, or left open past its day (not ended, IsLive)? What refuses a delete, and what a person must
 * stop or end. Never what lets a guest in: that is isLiveNow.
 * @param {{ status?: string, isLive?: boolean } | null | undefined} session
 */
export const isHeldLive = (session) => session?.status !== 'completed' && session?.isLive === true;

/**
 * The end of the local day `now` falls on, as an instant: what Go live writes as LiveUntil. After it the session takes no guests and says
 * "Left open" until a person ends it; nothing is written when it passes.
 * @param {number} now
 */
export const dayEnd = (now) => { const day = new Date(now); day.setHours(23, 59, 59, 999); return day.toISOString(); };
