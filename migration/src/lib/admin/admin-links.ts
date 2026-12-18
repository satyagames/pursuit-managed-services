import * as dataService from '../data/dataService.js';
import { sessionLink } from '../participant/session-link.js';

// Links the facilitator hands out, and the QR image of one, and the address of Today with a session (Prompt 47). Shared by Today, Clients and
// Guests and QR.

const localHosts = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Where participant devices open the app. On a laptop running the local server, `localhost` means
 * nothing to an iPad, so the first LAN address the server reports stands in for it.
 */
export async function participantPageUrl(): Promise<string> {
  const participantUrl = new URL('index.html', window.location.href);
  if (!localHosts.includes(window.location.hostname)) return participantUrl.href;
  try {
    const lanUrls = await dataService.getLanUrls() as string[];
    return new URL(participantUrl.pathname, lanUrls[0] ?? window.location.origin).href;
  } catch {
    return participantUrl.href;
  }
}

/** (Prompt 72) A session's own participant link: the participant page's address with ?s=<session id>. Several sessions are live together. */
export const sessionPageUrl = async (sessionId: string): Promise<string> => sessionLink(await participantPageUrl(), sessionId);

/** A QR code for `text` as an image address. The library is loaded only when a code is shown. */
export async function qrImage(text: string): Promise<string> {
  const [{ generate, correction }, { toSvgDataURL }] = await Promise.all([import('lean-qr'), import('lean-qr/extras/svg')]);
  return toSvgDataURL(generate(text, { minCorrectionLevel: correction.M }), { pad: 4 });
}

/** Copies text, falling back to the field's own selection where the clipboard API is unavailable. */
export async function copyText(text: string, field?: HTMLInputElement | null): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    field?.select();
    document.execCommand('copy');
  }
}

/** Prompt 47: the address of Today with a session selected, #today?session=<id> (lib/admin/today-sessions.js), for every link the page writes. */
export { todayHash } from './today-sessions.js';
