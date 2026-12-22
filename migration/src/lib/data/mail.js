// Section 17 (Prompt 70): one email, through the site's own SharePoint Server SendEmail (POST /_api/SP.Utilities.Utility.SendEmail, verbose JSON,
// the write token), docs/MAIL.md. It shapes the request (one To, the copy, the subject, the HTML body, the content-type header, Reply-To; never a
// From: the farm sends from its own outgoing address) and says what the answer means. The request itself is core.js's spHttp (the one fetch, the
// write token, its one renewal on a stale-token 403); core.js sends this one request no other time (a 429 is refused, not waited out), for a
// second could mail twice. On the local server it is the same call to server/send-email.js's stand-in. No state here.
//
// Passed on by the staff pages' door, staffService.js, not by dataService.js: the participant page carries none of it. The rules (who, to whom,
// how long, the log row, a press sent once) are lib/access/mail-send.js's, which is handed both doors.
//
// (Prompt 75) sendResultsEmail is the same one request for a results email: it first opens the write guard's results window for the place the
// files are of (guard.results: who may send results mail there), so the guard holds that message to the results email's rules (the allowed
// domains, links only to the report library), and closes it again however the send ends.
import { currentAccessGuard, request, send, sharePoint, spHttp } from './core.js';

const SEND_EMAIL = '/SP.Utilities.Utility.SendEmail';
const VERBOSE = 'application/json;odata=verbose';
const STALE_TOKEN = /security validation|request digest/i;
const keyValue = (Key, Value) => ({ __metadata: { type: 'SP.KeyValue' }, Key, Value, ValueType: 'Edm.String' });

/**
 * A failure, in one of three outcomes: refused (SharePoint said no: a 4xx, or false), unconfirmed (no answer that can be read: the mail may have gone)
 * or not-set-up (the farm has no outgoing e-mail, or no such endpoint: `moved`, as on SharePoint Online). `reason` is SharePoint's words, if any.
 */
const failure = (outcome, reason, more = {}) => Object.assign(new Error(reason || outcome), { outcome, code: `mail-${outcome}`, reason, ...more });

/** What a thrown error means for a message. A refusal before anything was sent (the write guard's, with its `code`) is passed on as it is. */
function outcomeOf(error) {
  const status = error?.sharePointStatus ?? error?.status;
  const reason = String(error?.message ?? '').replace(/^SharePoint \(\d+\):\s*/, '');
  if (error?.unreadable || error instanceof SyntaxError || error instanceof TypeError || ['TimeoutError', 'AbortError'].includes(error?.name)) return failure('unconfirmed', '', { status });
  if (typeof status !== 'number') return error;
  if (status === 404 || status === 410) return failure('not-set-up', reason, { status, moved: true });
  if (status >= 500) return /e-?mail|smtp/i.test(reason) ? failure('not-set-up', reason, { status, moved: false }) : failure('unconfirmed', reason, { status });
  return failure('refused', reason, { status });
}

/** The local server's call: a token from /contextinfo, then the message; a stale token is asked for again once. */
async function sendLocally(body) {
  for (let attempt = 0; ; attempt += 1) {
    const { FormDigestValue } = await request('POST', '/contextinfo');
    try {
      const { data } = await send('POST', SEND_EMAIL, { body, headers: { 'X-RequestDigest': FormDigestValue, Accept: VERBOSE } });
      return data?.d ?? data;
    } catch (error) {
      if (attempt > 0 || error?.status !== 403 || !STALE_TOKEN.test(String(error?.message))) throw error;
    }
  }
}

/**
 * Sends one message. Resolves to { ok: true } (and `farmVersion`, asked for with `farm`: /contextinfo's LibraryVersion, read first) when SharePoint
 * answered 200 with anything but false: the farm accepted it for its mail server, which is not "delivered". Throws `failure` otherwise, or the write
 * guard's AccessDenied or refusal, before anything is sent.
 * @param {{ to: string, cc?: string, replyTo?: string, subject: string, bodyHtml: string }} message
 * @param {{ farm?: boolean }} [options]
 */
export async function sendEmail({ to, cc = '', replyTo = '', subject, bodyHtml }, { farm = false } = {}) {
  const properties = {
    __metadata: { type: 'SP.Utilities.EmailProperties' }, To: { results: [to] }, CC: { results: cc ? [cc] : [] }, Subject: subject, Body: bodyHtml,
    AdditionalHeaders: { __metadata: { type: 'Collection(SP.KeyValue)' }, results: [keyValue('content-type', 'text/html'), ...(replyTo ? [keyValue('Reply-To', replyTo)] : [])] },
  };
  const version = !farm ? null : await (sharePoint ? spHttp('POST', '/contextinfo', { digest: false }).then(({ data }) => (data.GetContextWebInformation ?? data).LibraryVersion) : request('POST', '/contextinfo').then((data) => data.LibraryVersion)).catch(() => null);
  const farmVersion = version ? { farmVersion: String(version) } : {};
  let reply;
  try {
    reply = sharePoint ? (await spHttp('POST', SEND_EMAIL, { body: { properties }, headers: { Accept: VERBOSE }, ladder: false })).data : await sendLocally({ properties });
  } catch (error) {
    throw Object.assign(outcomeOf(error), farmVersion);
  }
  if (reply?.SendEmail === false || reply?.value === false) throw failure('refused', 'SharePoint did not accept the notification email', farmVersion);
  return { ok: true, ...farmVersion };
}

/**
 * (Prompt 75) Sends one results email: the same request as sendEmail, inside the write guard's results window for `target` (a session's
 * { clientId, sessionId, date }, or {} for the Dashboard's report). Throws AccessDenied, sending nothing, for a person who may not send results mail
 * there; otherwise resolves and throws as sendEmail does.
 * @param {{ to: string, cc?: string, replyTo?: string, subject: string, bodyHtml: string }} message
 * @param {{ target?: { clientId?: string, sessionId?: string, date?: string } }} [options]
 */
export async function sendResultsEmail(message, { target = {} } = {}) {
  const close = currentAccessGuard()?.results?.(target) ?? (() => {});
  try {
    return await sendEmail(message);
  } finally {
    close();
  }
}
