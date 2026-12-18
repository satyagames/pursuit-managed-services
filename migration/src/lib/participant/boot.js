// What the participant page reads before its first screen, and in what order. No DOM and no
// Svelte: App.svelte hands this the data service and applies the result, and
// scripts/test-participant-storage.js runs it against the mocked SharePoint REST to count requests.
//
// The budget is 8 requests to the first screen a participant can act on (plan 4.3), and since Phase 10j two rounds (requests that wait for
// each other, one after another; scripts/test-participant-waits.js counts them):
//
//   round 1   AppSettings (the lists' version)    (+ the signed-in user and the session the link names, else the sessions that
//                                                    are live, Prompt 72; or the visit's Track and its own Responses item with ?t=)
//   round 2   Client, Sections(ClientId)           side by side, with the visit's Session, or on the plain link the session's
//                                                  Tracks (has this account visited today?)
//   round 3   that earlier visit's Responses item, only when there is one
//
// The activities' questions and options are not waited for (Phase 10j): lib/participant/activity-content.js reads those of every enabled activity once
// the first screen is up (App.svelte), or when an activity is opened first.
//
// A first QR scan keeps to the same 8 (dataService's openQrScan):
//
//   round 1   the code and AppSettings, and the write token
//   round 2   Session, Client, Sections(ClientId), the visitor (or the signed-in user, for a staff
//             code) and the Tracks item type: one $batch request
//   round 3   the new Track, beside the enabled activities' Questions and Options (held, not waited for)
//   round 4   the write that claims the code (and, for a session's first device, the one that
//             moves the session to in-progress: 9)
//
// Nothing here is kept between page loads.

import { visitGoneNotice } from './visit-notice.js';
import { STEP_PATHS, checkOf, nextStep } from './confidence-check.js';

/** Paths that need a visit; without one the participant belongs on Welcome. (The confidence check's two screens since Phase 20.) */
const VISIT_PATHS = ['/agenda', '/quiz', '/feedback', '/thank-you', '/check-in', '/check-out'];

/**
 * @typedef {object} BootResult
 * @property {{ status: string, reason: string | null, settings: any, client: any, session: any, sections: any[] }} experience
 * @property {{ id: string | null, displayName: string } | null} user The signed-in account, when it was asked for.
 * @property {boolean} userDeferred A staff visit was resumed: ask who is signed in once the screen is up.
 * @property {any | null} track The visit this page carries on (resumed, or just claimed from a QR code).
 * @property {string | null} pictureUrl A guest's picture, from the guest record a QR scan read (Prompt 23).
 * @property {{ responses: any[], ref: unknown } | null | undefined} own The visit's saved answers; undefined when they were not read.
 * @property {boolean} accountChecked The staff member's earlier visit was looked for (so Welcome need not look again).
 * @property {any | null} accountTrack A staff member's earlier visit to today's session, offered on Welcome.
 * @property {{ responses: any[], ref: unknown } | null | undefined} accountOwn That earlier visit's saved answers.
 * @property {string} notice Words for the participant when the link or code could not be used.
 * @property {string | null} code The machine-readable reason behind `notice`.
 * @property {string | null} destination Where to route: a path, or null to stay on the requested one.
 * @property {boolean} keepTrackInUrl Keep ?t= on the address although the visit was not resumed (its session ended).
 * @property {boolean} claimed The visit was created by this page load from a QR code.
 */

/**
 * @param {any} api migration/src/lib/data/dataService.js (or a stand-in with the same functions).
 * @param {{ trackId?: string | null, qrToken?: string | null, sessionId?: string | null, path?: string, content?: { start(sections: any[]): Promise<void> } | null }} [request]
 *   `sessionId` is the session the page's link names (?s=, Prompt 72); a visit (`trackId`) and a code go by their own session.
 *   `content` is the page's holder of the activities' questions (lib/participant/activity-content.js): a QR scan has it read them beside the claim.
 * @returns {Promise<BootResult>}
 */
export async function bootParticipant(api, { trackId = null, qrToken = null, sessionId = null, path = '/', content = null } = {}) {
  /** @type {BootResult} */
  const result = {
    experience: /** @type {any} */ (null), user: null, userDeferred: false, track: null, pictureUrl: null, own: undefined,
    accountChecked: false, accountTrack: null, accountOwn: undefined, notice: '', code: null, destination: null,
    keepTrackInUrl: false, claimed: false,
  };
  const whoIsSignedIn = async () => {
    try { return await api.getCurrentUser(); } catch (cause) {
      console.warn('Could not read the signed-in SharePoint display name.', cause);
      return null;
    }
  };
  const needsVisit = VISIT_PATHS.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));

  if (qrToken) {
    // A first scan. One pass reads the code and today's experience (rounds 1 and 2 above, with the
    // code read beside AppSettings and its visitor beside the client); the writes that claim the
    // code then go out while the first activity is being read. The code is single use: `claim`
    // rejects with a `code` when another device took it first.
    const scan = await api.openQrScan(qrToken);
    result.user = scan.user;
    result.experience = scan.experience;
    result.destination = '/welcome';
    let refusal = scan.failure;
    if (!refusal) {
      // The activities' questions, read beside the claim and held, not waited for: if the read fails the visit still starts, and an
      // activity reads its own when it is opened.
      if (result.experience.status === 'live') void content?.start(result.experience.sections);
      try {
        result.track = await scan.claim();
        result.pictureUrl = scan.pictureUrl ?? null;
        result.claimed = true;
        result.own = null; // a visit that began a moment ago has saved nothing
      } catch (cause) {
        if (!cause || typeof cause !== 'object' || !('code' in cause)) throw cause;
        refusal = cause;
      }
    }
    if (refusal) {
      result.notice = refusal instanceof Error ? refusal.message : 'This code could not be used.';
      result.code = /** @type {{ code: string }} */ (refusal).code;
    }
    return result;
  } else {
    // (Prompt 72) By the session, never by the settings item (read here for the lists' version alone). With no visit, the session the link
    // names (?s=), else the plain link's rule (the one live session), is asked for beside that first request, with a staff session's visits
    // (Phase 10j), so that Welcome can offer the one this account already has; the first screen can do without those. A site of another
    // version fails that read too and says so through the settings read, so its own failure is held until that one has answered.
    const held = (/** @type {unknown} */ cause) => ({ failed: cause });
    const [, track, own, user, opened] = await Promise.all([
      api.getAppSettings(),
      trackId ? api.getClientTrack(trackId) : null,
      trackId ? api.getParticipantResponses(trackId) : undefined,
      trackId ? null : whoIsSignedIn(),
      // (The visits are for an account's earlier visit: the local server has no account, so they are not asked for there.)
      trackId ? null : api.getLiveExperience({ sessionId, visits: api.isSharePointMode?.() ?? true }).catch(held),
    ]);
    if (opened?.failed) throw opened.failed;
    result.user = user;
    // A visit's own session, which its record names with its client (three reads side by side). A visit that is gone falls back to the link.
    const { visits = null, ...experience } = opened ?? await api.getLiveExperience(track ? { sessionId: track.sessionId, clientId: track.clientId } : { sessionId });
    const tracks = experience.status === 'live' && user?.id ? visits : null;
    result.experience = experience;
    const live = result.experience.status === 'live';

    if (trackId && !track) {
      // A visit that is not on record any more (removed from Results, or cleaned up): say what to do next (Phase 9b, DI-9).
      result.notice = visitGoneNotice(result.experience?.session?.participationMode === 'client-visit');
      result.destination = '/welcome';
    } else if (trackId && result.experience.reason === 'session-not-live') {
      // (Prompt 72: only when the visit's own session is not live. Other sessions being live is nothing to this visit.)
      result.notice = 'This session is not live any more. Ask your facilitator for help.';
      result.code = 'session-not-live';
      result.destination = '/welcome';
    } else if (trackId && !live) {
      if (result.experience.reason === 'session-ended') {
        result.notice = 'This session has ended.';
        result.code = 'session-ended';
        result.keepTrackInUrl = true;
      }
      result.destination = '/welcome';
    } else if (trackId) {
      result.track = track;
      result.own = own;
      result.userDeferred = !track.visitorId; // a named visitor's page never needs the account's name
      // (Phase 20: a visit whose session asks the confidence check resumes on its step: Before first, or Thank you once After is given.
      // Without the check this is the hub, as it always was.)
      const check = checkOf({ session: result.experience.session, sections: result.experience.sections });
      result.destination = path === '/' ? STEP_PATHS[nextStep({ check, answers: own?.responses ?? [] })] : null;
    } else if (needsVisit) {
      result.destination = '/welcome';
    }

    // The earlier visit, used only for a live session of staff whose visits were read; otherwise nothing of that read is kept or offered.
    if (tracks && live && !result.track) {
      try {
        const earlier = tracks
          .filter((entry) => !entry.visitorId && entry.sharePointUserId === user.id)
          .sort((left, right) => (right.createdAt ?? '').localeCompare(left.createdAt ?? ''))[0] ?? null;
        const own = earlier ? await api.getParticipantResponses(earlier.id) : undefined;
        result.accountChecked = true;
        result.accountTrack = earlier;
        result.accountOwn = own;
      } catch (cause) {
        console.warn('Could not look for an earlier visit of this account.', cause);
      }
    }
  }
  return result;
}

/**
 * Whether the page fetches the write token ahead once its first screen is up and its visit is logged (Phase 10j; dataService.prepareWrites): where a
 * visit can begin, or goes on. False where the page can write nothing.
 * @param {Pick<BootResult, 'experience' | 'track' | 'code'>} boot
 * @returns {boolean}
 */
export function writesAhead({ experience, track, code }) {
  const session = experience?.status === 'live' ? experience.session : null;
  const canBegin = Boolean(session) && !track && !code && session.participationMode !== 'client-visit';
  return canBegin || Boolean(track);
}

