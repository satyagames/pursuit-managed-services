// The stand-in for SharePoint Server's own POST /_api/SP.Utilities.Utility.SendEmail (Prompt 70, docs/MAIL.md), shared by the local server
// (server/index.js, under /api) and the mocked SharePoint (scripts/sharepoint-fake.js). It sends no mail: it checks the write token and the body's
// shape as SharePoint takes it (one To, the copy, the subject, the HTML content-type header, never a From of our own), answers as the farm does, and
// hands each message it "sends" to `record` (the local server appends it to mail-sent.jsonl beside the data).
//
// PMS_SEND_EMAIL chooses the answer: send (the default: 200 with {"d":{"SendEmail":null}}, what the real farm answered, 17 Dec 2026),
// not-configured (500, the farm's words when outgoing e-mail is off, ASSUMED until seen), error (500, other words), bad-digest (403 "security
// validation" once, then send), refuse (200 with {"d":{"SendEmail":false}}), unreadable (200 with a page that is not JSON), drop (the connection
// closes with no answer), slow (send, after SLOW_MS) or gone (404: the endpoint is not there, as on SharePoint Online since 31 Oct 2025).
import { randomUUID } from 'node:crypto';
import { appendFile } from 'node:fs/promises';

export const SEND_EMAIL_PATH = '/SP.Utilities.Utility.SendEmail';
export const SEND_EMAIL_MODES = Object.freeze(['send', 'not-configured', 'error', 'bad-digest', 'refuse', 'unreadable', 'drop', 'slow', 'gone']);
/** What SharePoint Server says when its web application has no outgoing e-mail (SPUtility's words; ASSUMED until the farm shows them, QA-TESTING.md). */
export const NOT_CONFIGURED_WORDS = 'The e-mail message cannot be sent. Make sure the outgoing e-mail settings for the server are configured correctly.';
export const DIGEST_WORDS = 'The security validation for this page is invalid and might be corrupted. Please use your web browser\'s Back button to try your operation again.';
export const SLOW_MS = 3_000;

/** The mode PMS_SEND_EMAIL asks for (send when it names none of them). @param {Record<string, string | undefined>} env */
export const sendEmailMode = (env = process.env) => {
  const asked = String(env.PMS_SEND_EMAIL ?? '').trim().toLowerCase();
  return SEND_EMAIL_MODES.includes(asked) ? asked : 'send';
};

const ADDRESS = /^[^\s@;,<>"]+@[^\s@;,<>"]+\.[^\s@;,<>"]+$/;

/**
 * What is wrong with a SendEmail body, as the farm would refuse it (400), or '' when it is well formed: `properties` typed
 * SP.Utilities.EmailProperties, exactly one To address, a CC of none or one, a subject and a body, the content-type header text/html, and no From.
 * @param {any} body
 */
export function sendEmailProblem(body) {
  const properties = body?.properties;
  if (properties?.__metadata?.type !== 'SP.Utilities.EmailProperties') return 'The body must carry properties typed SP.Utilities.EmailProperties.';
  const to = properties.To?.results;
  if (!Array.isArray(to) || to.length !== 1 || !ADDRESS.test(String(to[0]))) return 'To must hold exactly one address.';
  const cc = properties.CC?.results ?? [];
  if (!Array.isArray(cc) || cc.length > 1 || cc.some((address) => !ADDRESS.test(String(address)))) return 'CC must hold no address or one.';
  if ('From' in properties) return 'The app never sets a From.';
  if (!String(properties.Subject ?? '').trim() || /[\r\n]/.test(String(properties.Subject))) return 'The subject must be one line.';
  if (!String(properties.Body ?? '').trim()) return 'The body is empty.';
  const headers = properties.AdditionalHeaders?.results ?? [];
  if (!headers.some((entry) => String(entry?.Key).toLowerCase() === 'content-type' && entry?.Value === 'text/html')) return 'The content-type header must say text/html.';
  return '';
}

const json = (status, data) => ({ status, headers: { 'Content-Type': 'application/json;odata=verbose;charset=utf-8' }, body: JSON.stringify(data) });
const refusal = (status, message, code = '-2130575251, Microsoft.SharePoint.SPException') => json(status, { error: { code, message: { lang: 'en-US', value: message } } });

/**
 * One stand-in. `digestOk(digest)` says whether a write token is good; `record(mail)` keeps what was "sent". Its `answer({ headers, body })` resolves
 * to { status, headers, body } or { drop: true } (the connection closed). `mode` may be changed later (`standIn.mode = 'refuse'`).
 * @param {{ mode?: string, digestOk: (digest: string | undefined) => boolean, record?: (mail: object) => unknown, slowMs?: number, now?: () => Date }} options
 */
export function createSendEmailStandIn({ mode = 'send', digestOk, record = () => {}, slowMs = SLOW_MS, now = () => new Date() }) {
  let staleNext = true; // bad-digest: the first try of each message is refused, the renewed one goes
  const standIn = {
    mode,
    /** The messages "sent", newest last. */
    sent: [],
    /** @param {{ headers: Record<string, string>, body: unknown }} request headers in lower case; body as text or parsed */
    async answer({ headers, body }) {
      if (standIn.mode === 'gone') return refusal(404, 'Cannot find resource for the request SP.Utilities.Utility.SendEmail.', '-1, Microsoft.SharePoint.Client.ResourceNotFoundException');
      if (!digestOk(headers['x-requestdigest'])) return refusal(403, DIGEST_WORDS, '-2130575252, Microsoft.SharePoint.SPException');
      if (standIn.mode === 'bad-digest' && staleNext) { staleNext = false; return refusal(403, DIGEST_WORDS, '-2130575252, Microsoft.SharePoint.SPException'); }
      let parsed = body;
      if (typeof body === 'string') { try { parsed = JSON.parse(body); } catch { parsed = null; } }
      const problem = sendEmailProblem(parsed);
      if (problem) return refusal(400, problem);
      if (standIn.mode === 'drop') return { drop: true };
      if (standIn.mode === 'not-configured') return refusal(500, NOT_CONFIGURED_WORDS);
      if (standIn.mode === 'error') return refusal(500, 'Something went wrong on the server. (the stand-in was told to fail)', '-2146232832, Microsoft.SharePoint.SPException');
      if (standIn.mode === 'refuse') return json(200, { d: { SendEmail: false } });
      if (standIn.mode === 'slow') await new Promise((resolve) => { setTimeout(resolve, slowMs); });
      const { To, CC, Subject, Body, AdditionalHeaders } = parsed.properties;
      const replyTo = (AdditionalHeaders?.results ?? []).find((entry) => String(entry?.Key).toLowerCase() === 'reply-to')?.Value ?? '';
      const mail = { at: now().toISOString(), to: To.results[0], cc: CC?.results?.[0] ?? '', replyTo, subject: Subject, body: Body };
      standIn.sent.push(mail);
      await record(mail);
      staleNext = true;
      if (standIn.mode === 'unreadable') return { status: 200, headers: { 'Content-Type': 'text/html' }, body: '<html><body>Working on it...</body></html>' };
      return json(200, { d: { SendEmail: null } });
    },
  };
  return standIn;
}

/**
 * The local server's routes, under its /api (server/index.js): POST /api/contextinfo hands out this process's write token, and
 * POST /api/SP.Utilities.Utility.SendEmail answers as the stand-in does, each "sent" message appended to `sentFile` as one JSON line. A refusal
 * goes as the local API's errors do, { error: words } with the status. Returns the stand-in (its `mode` may be changed; `sent` is what went).
 * @param {{ post: Function }} app an Express app or router, with express.json() before it
 * @param {{ mode?: string, sentFile: string }} options
 */
export function mountSendEmail(app, { mode = sendEmailMode(), sentFile }) {
  const digest = `local-digest-${randomUUID()}`;
  const standIn = createSendEmailStandIn({ mode, digestOk: (given) => given === digest, record: (mail) => appendFile(sentFile, `${JSON.stringify(mail)}\n`) });
  app.post('/api/contextinfo', (req, res) => { res.json({ FormDigestValue: digest, FormDigestTimeoutSeconds: 1800, LibraryVersion: 'local' }); });
  app.post(`/api${SEND_EMAIL_PATH}`, async (req, res, next) => {
    try {
      const headers = Object.fromEntries(Object.entries(req.headers).map(([name, value]) => [name.toLowerCase(), String(value)]));
      const said = await standIn.answer({ headers, body: req.body });
      if (said.drop) { req.socket.destroy(); return; }
      const words = said.status >= 400 ? JSON.parse(said.body)?.error?.message?.value : null;
      if (words) res.status(said.status).json({ error: words });
      else res.status(said.status).type(said.headers['Content-Type']).send(said.body);
    } catch (error) { next(error); }
  });
  return standIn;
}
