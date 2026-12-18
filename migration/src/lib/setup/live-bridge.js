// Setup's tools until its own Live sessions card (Prompt 72, Phase 5): the session that is live now and went live last, read off the sessions' own
// rows by the one rule (lib/schema/live-rule.js). Setup's checks that still speak of "the live session" take it from here; nothing is written.
import { heldLive } from '../admin/today-sessions.js';
import { isLiveNow } from '../schema/live-rule.js';

/** The session live now that went live last, or null. @param {any[]} sessions @param {number} [now] */
export const latestLive = (sessions, now = Date.now()) => heldLive(sessions).find((session) => isLiveNow(session, now)) ?? null;
