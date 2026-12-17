// The access email's Send (Prompt 70; Prompt 69 queued it for a Power Automate flow, which an on-premises site cannot have): the admin page sends
// it at once through the site's own SharePoint Server SendEmail (the data layer's sendEmail, lib/data/mail.js, through the staff pages' door staffService.js), then writes one row to the mail log
// (PMSMailOutbox, add only) saying what SharePoint answered: Sent (accepted for its mail server, which is not "delivered"), Failed (refused, with the
// reason) or Unconfirmed (no answer that can be read: it may have gone). This file checks a message first (a known person at their stored address, the
// sender's own copy, one address each, no line break that could start a header, the lengths), sends a press of Send once (its RequestId, in this
// page's memory and in the log), stops the same message to the same person twice within two minutes, says each state in words, and says Setup's
// Email sending card. The page's checks stop honest mistakes; the write guard (lib/access/guard.js) holds the same at the request, and SharePoint
// itself sends only for an account that may.
//
// The data service is handed in (`api`), as lib/admin/admin-today.js is, so the participant page carries none of this. Plain JS with no DOM
// (scripts/test-mail-send.js); only the admin page and Setup import it. The product's name is handed in (APP_NAME, which Node cannot load).
import { AccessDenied } from './access-denied.js';
import { KINDS } from './access-message.js';
import { can } from './can.js';

/** What a row's Kind may say: an access message's kind, or Setup's test. */
export const MAIL_KINDS = Object.freeze([...KINDS, 'test']);
/** What a log row's Status may say: Sent (SharePoint accepted it for its mail server), Failed (refused) or Unconfirmed (delivery uncertain). */
export const MAIL_STATUS = Object.freeze(['Sent', 'Failed', 'Unconfirmed']);
/** Who may send: those who may give access, as the role matrix has them (no cell of it changed). */
export const SEND_ACTIONS = Object.freeze(['team.assign', 'users.manage']);
export const SUBJECT_MAX = 200;
export const BODY_MAX = 8_000;
/** The Error column's longest. */
export const ERROR_MAX = 500;
/** The same kind and subject to the same person, not Failed, within this long, is already on its way; Send again waits as long after Sent or Unconfirmed. */
export const DUPLICATE_MS = 120_000;
export const AGAIN_AFTER_MS = 120_000;
/** Setup's card: a test Sent this recent says Ready; the tidy-up deletes log rows older than this. */
export const PROOF_DAYS = 30;
/** One address: no list, no `;` or `,`, no space or line break (a header cannot be slipped in), something@something.something. */
export const ONE_ADDRESS = /^[^\s@;,<>"()]+@[^\s@;,<>"()]+\.[^\s@;,<>"()]+$/;
/** The log's columns a check reads (named, as every item read is). */
const LOG_COLUMNS = Object.freeze(['id', 'requestId', 'toEmail', 'kind', 'subject', 'status', 'requestedAt', 'sentAt', 'error']);

/** What the farm administrator is asked to do when outgoing e-mail is off (Setup's card has it with a Copy button). */
export const FARM_REQUEST = 'Please configure Outgoing E-mail Settings for the web application that hosts this site (Central Administration > Application Management > Manage web applications > Outgoing E-Mail), with a From address, and allow the SharePoint front-end servers to relay through the SMTP server.';

/** The words of the panel and of Setup's test (rule 10: user-visible). */
export const MAIL_WORDS = Object.freeze({
  explain: (email) => `Send asks SharePoint's mail server to send this message to ${email}. You are copied. Open email draft sends it from your own mail program instead.`,
  sending: 'Sending...',
  sent: (email, time) => `Sent to the mail server for ${email} at ${time}. It should arrive within a few minutes; check Junk if it does not.`,
  notLogged: 'Sent, but the record could not be saved.',
  refused: (reason) => `Not sent: ${reason}.`,
  unconfirmed: (email) => `Could not confirm that it was sent. Check with ${email} before you send it again.`,
  notSetUp: 'Email sending is not set up on this server yet. Ask the farm administrator to turn on outgoing e-mail, or use Open email draft.',
  moved: 'This site has no SharePoint Server SendEmail (it answered 404 or 410): it may have moved to SharePoint Online, where the endpoint was retired. Use Open email draft; docs/MAIL.md says how a Power Automate flow (Prompt 69\'s design) would bring Send back.',
  denied: 'Your access does not allow sending this.',
  duplicate: 'This message is already on its way.',
  unknown: 'This person is not in People with this email address, so the app does not send to it. Use Open email draft instead.',
  address: 'This is not one email address, so the app does not send to it. Use Open email draft instead.',
  cc: 'The copy goes to you or to no one.',
  tooLong: 'This message is too long to send. Shorten it, or use Open email draft.',
  again: 'Send again sends a second copy.',
  noReason: 'SharePoint gave no reason',
  /** SharePoint's 403 "Access denied" to SendEmail: on PCOE only site owners and site collection admins may send (QA-TESTING.md 329, 4 Nov 2026). */
  ownersOnly: 'SharePoint on this site lets only its owners send mail. Ask a site owner to send it, or use Open email draft',
  unconfirmedLog: 'SharePoint gave no answer that could be read',
});

const lower = (text) => String(text ?? '').trim().toLowerCase();
const refuse = (words, code) => Object.assign(new Error(words), { code });
const timeOf = (row) => Date.parse(row?.requestedAt ?? '') || 0;
const sentTime = (row) => Date.parse(row?.sentAt ?? '') || timeOf(row);
const reasonOf = (text) => String(text ?? '').trim().replace(/[.\s]+$/, '');

/** A new RequestId: made once for each press of Send. */
export const newRequestId = () => globalThis.crypto.randomUUID();

/** This page's memory of its presses: each RequestId's result (a promise while it is sending), and the results, for the two-minute rule. */
export const newMailMemory = () => ({ requests: new Map(), results: [] });
const MEMORY = newMailMemory();

/**
 * Setup's test: to the signed-in person's own address alone, no copy.
 * @param {any} access @param {{ requestId?: string, appName?: string }} [options]
 */
export function testMail(access, { requestId = newRequestId(), appName = 'the app' } = {}) {
  const email = lower(access?.person?.email);
  return {
    requestId, kind: 'test', person: { key: access?.person?.key ?? email, email }, cc: '', subject: `A test email from ${appName}`,
    bodyHtml: `This is a test of ${appName}'s email sending, sent from Setup. If you can read it, SharePoint's mail server sends the app's mail.`,
  };
}

/** What a log row says, as a result: its outcome and words' parts. */
function resultOf(row, logged = true) {
  const outcome = row.status === 'Sent' ? 'sent' : row.status === 'Unconfirmed' ? 'unconfirmed' : 'refused';
  return { requestId: row.requestId, status: row.status, outcome, toEmail: row.toEmail, kind: row.kind, subject: row.subject, at: row.sentAt || row.requestedAt, reason: row.error ?? '', moved: false, logged };
}

/** The same message to the same person, not Failed, within two minutes of `now`. */
const sameRecently = (results, { toEmail, kind, subject }, now) => results.some((one) => one.toEmail === toEmail && one.kind === kind && one.subject === subject
  && one.status !== 'Failed' && Math.abs(now.getTime() - (Date.parse(one.at ?? '') || 0)) < DUPLICATE_MS);

/**
 * Sends one message and logs it. Resolves to the result: { requestId, status: Sent | Failed | Unconfirmed, outcome: sent | refused | unconfirmed |
 * not-set-up, toEmail, kind, subject, at, reason, moved, logged, farmVersion? }. The same `requestId` again resolves to the first result (from this
 * page's memory, or its log row) and sends nothing. Throws, sending nothing: AccessDenied for anyone who may not give access (before anything is
 * read); and, in words with a `code`, a kind it does not know ('kind'), not one address ('address'), a copy to anyone but the sender ('cc'), a long or
 * two-line subject or a long body ('too-long'), a person not in PMSUsers at that stored address ('unknown-person'; a test goes only to the sender), the
 * same message within two minutes ('duplicate'). The write guard's own refusals are passed on as they are.
 * @param {{ readAccessRows: Function, readLists: Function, addAccessRecord: Function, sendEmail: Function }} api the data service's two doors, dataService.js and staffService.js
 * @param {any} access the signed-in person's access
 * @param {{ requestId: string, kind: string, person: { key: string, email: string }, cc?: string, subject: string, bodyHtml: string, requestedBy?: string }} message
 * @param {{ now?: Date, memory?: ReturnType<typeof newMailMemory>, farm?: boolean }} [options] `farm`: also read the farm's version (Setup)
 */
export async function sendMail(api, access, message, { now = new Date(), memory = MEMORY, farm = false } = {}) {
  const { requestId } = message;
  if (!SEND_ACTIONS.some((action) => can(access, action, {}, { now }))) throw new AccessDenied('team.assign');
  if (requestId && memory.requests.has(requestId)) return memory.requests.get(requestId);
  const pending = sendOnce(api, access, message, { now, memory, farm });
  if (requestId) memory.requests.set(requestId, pending);
  try {
    return await pending;
  } catch (error) {
    memory.requests.delete(requestId); // (nothing was sent: the same press may try again)
    throw error;
  }
}

async function sendOnce(api, access, { requestId, kind, person, cc = '', subject, bodyHtml, requestedBy = access?.person?.key ?? '' }, { now, memory, farm }) {
  if (!MAIL_KINDS.includes(kind)) throw refuse(`"${kind}" is not a kind of message.`, 'kind');
  if (!requestId) throw refuse('A message needs its RequestId.', 'kind');
  const sender = lower(access?.person?.email);
  const toEmail = lower(person?.email);
  const ccEmail = lower(cc);
  if (!ONE_ADDRESS.test(toEmail)) throw refuse(MAIL_WORDS.address, 'address');
  if (ccEmail && (ccEmail !== sender || !ONE_ADDRESS.test(ccEmail))) throw refuse(MAIL_WORDS.cc, 'cc');
  const text = String(subject ?? '');
  if (!text.trim() || text.length > SUBJECT_MAX || /[\r\n]/.test(text) || String(bodyHtml ?? '').length > BODY_MAX) throw refuse(MAIL_WORDS.tooLong, 'too-long');
  if (kind === 'test') {
    if (toEmail !== sender) throw refuse(MAIL_WORDS.unknown, 'unknown-person');
  } else {
    const { user } = await api.readAccessRows(person.key);
    if (!user || ![lower(user.email), lower(user.id)].includes(toEmail)) throw refuse(MAIL_WORDS.unknown, 'unknown-person');
  }
  const asked = { toEmail, kind, subject: text };
  if (sameRecently(memory.results, asked, now)) throw refuse(MAIL_WORDS.duplicate, 'duplicate');
  // The log, in one request: this press's row, and this person's rows (both indexed; a sender reads only their own rows). A log that cannot be read
  // does not stop the message: this page's memory still holds.
  const [mine, theirs] = await api.readLists([
    { list: 'mailoutbox', where: { requestId }, columns: LOG_COLUMNS, top: 1 }, { list: 'mailoutbox', where: { toEmail }, columns: LOG_COLUMNS },
  ]).catch(() => [[], []]);
  if (mine?.[0]) return resultOf(mine[0]);
  if (sameRecently((theirs ?? []).map((row) => resultOf(row)), asked, now)) throw refuse(MAIL_WORDS.duplicate, 'duplicate');

  let outcome = 'sent';
  let reason = '';
  let logReason = '';
  let moved = false;
  let farmVersion;
  try {
    ({ farmVersion } = await api.sendEmail({ to: toEmail, cc: ccEmail, replyTo: ccEmail, subject: text, bodyHtml }, { farm }));
  } catch (error) {
    if (!error?.outcome) throw error; // (AccessDenied, or the guard's refusal: nothing was sent, and nothing is logged)
    ({ outcome, farmVersion } = error);
    logReason = reasonOf(error.reason);
    reason = error.status === 403 && /access denied|unauthori[sz]ed/i.test(logReason) ? MAIL_WORDS.ownersOnly : logReason;
    moved = Boolean(error.moved);
  }
  const status = outcome === 'sent' ? 'Sent' : outcome === 'unconfirmed' ? 'Unconfirmed' : 'Failed';
  const at = now.toISOString();
  const logError = status === 'Sent' ? '' : (logReason || (status === 'Unconfirmed' ? MAIL_WORDS.unconfirmedLog : MAIL_WORDS.noReason)).slice(0, ERROR_MAX);
  const row = {
    id: `mail-${requestId}`, requestId, toEmail, ccEmail, subject: text, bodyHtml, kind, targetUser: person.key, requestedBy, requestedAt: at, status,
    ...(status === 'Sent' ? { sentAt: at } : {}), ...(logError ? { error: logError } : {}),
  };
  let logged = true;
  try {
    await api.addAccessRecord('mailoutbox', row);
  } catch (error) {
    logged = /** @type {any} */ (error)?.status === 409; // (its row is there already)
  }
  const result = { requestId, status, outcome, toEmail, kind, subject: text, at, reason, moved, logged, ...(farmVersion ? { farmVersion } : {}) };
  memory.results.push(result);
  return result;
}

/**
 * Setup's list: the newest rows first, at most `top`. Setup reads the list whole (a site owner reads every row; the tidy-up keeps it short).
 * @param {{ listAccessRecords: Function }} api @param {{ top?: number }} [options]
 */
export async function listMail(api, { top = 10 } = {}) {
  const rows = await api.listAccessRecords('mailoutbox');
  return rows.sort((a, b) => timeOf(b) - timeOf(a)).slice(0, top);
}

/** "10:42", 24-hour, in the browser's zone (`timeZone` for the tests). */
const clock = (iso, timeZone) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });

/**
 * The panel's view of a result: its state (sent, refused, unconfirmed, not-set-up), its words, its icon, whether Send is offered again and what the
 * disabled button says until then, the line beside Send again, and `record` (the log row was not saved).
 * @param {{ outcome: string, toEmail: string, at: string, reason?: string, moved?: boolean, logged?: boolean }} result
 * @param {{ now?: Date, timeZone?: string }} [options]
 */
export function mailView(result, { now = new Date(), timeZone = undefined } = {}) {
  const waited = now.getTime() - (Date.parse(result.at) || 0) >= AGAIN_AFTER_MS;
  const later = (state, icon, words, button) => ({ state, icon, words, sendAgain: waited, button, note: waited ? MAIL_WORDS.again : '', record: '' });
  if (result.outcome === 'sent') {
    return { ...later('sent', 'check-circle', MAIL_WORDS.sent(result.toEmail, clock(result.at, timeZone)), 'Sent'), record: result.logged === false ? MAIL_WORDS.notLogged : '' };
  }
  if (result.outcome === 'unconfirmed') return later('unconfirmed', 'info', MAIL_WORDS.unconfirmed(result.toEmail), 'Send again');
  if (result.outcome === 'not-set-up') return { state: 'not-set-up', icon: 'alert-octagon', words: MAIL_WORDS.notSetUp, sendAgain: true, button: 'Send again', note: '', record: '' };
  return { state: 'refused', icon: 'alert-triangle', words: MAIL_WORDS.refused(reasonOf(result.reason) || MAIL_WORDS.noReason), sendAgain: true, button: 'Send again', note: MAIL_WORDS.again, record: '' };
}

/** The words for what stopped a press of Send before anything was sent: access, the page's own checks, or what went wrong. @param {any} error */
export function refusalWords(error) {
  if (error?.code === 'access-denied') return MAIL_WORDS.denied;
  if (['unknown-person', 'duplicate', 'cc', 'too-long', 'kind', 'address'].includes(error?.code)) return error.message;
  return `Not sent: ${reasonOf(String(error?.message ?? error).replace(/^SharePoint \(\d+\):\s*/, ''))}. Open email draft is the fallback.`;
}

const STATE_WORDS = Object.freeze({ 'not-set-up': 'Not set up', 'not-tested': 'Not tested', ready: 'Ready', 'not-working': 'Not working' });
const AREA_OF = Object.freeze({ 'not-set-up': 'optional', 'not-tested': 'optional', ready: 'ready', 'not-working': 'attention' });
const dayOf = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Setup's Email sending card, from the log's rows (null: the list is not there): Not set up; Not tested (no test row, or none in 30 days); Ready (the
 * newest test row is Sent, under 30 days old); Not working (the newest test row is Failed or Unconfirmed: its reason). `area` is the rail's word.
 * @param {any[] | null} rows @param {Date} [now]
 */
export function emailSendingState(rows, now = new Date()) {
  const of = (state, words) => ({ state, word: STATE_WORDS[state], area: AREA_OF[state], words });
  if (!rows) return of('not-set-up', 'Apply the lists first.');
  const [test] = rows.filter((row) => row.kind === 'test').sort((a, b) => timeOf(b) - timeOf(a));
  if (!test) return of('not-tested', 'No test email has been sent yet. Press Send a test email.');
  if (test.status === 'Failed') return of('not-working', `The newest test email was not sent: ${reasonOf(test.error) || MAIL_WORDS.noReason}.`);
  if (test.status === 'Unconfirmed') return of('not-working', `The newest test email could not be confirmed: ${reasonOf(test.error) || MAIL_WORDS.unconfirmedLog}.`);
  if (test.status === 'Sent' && now.getTime() - sentTime(test) < PROOF_DAYS * 86_400_000) return of('ready', `A test email went to the mail server on ${dayOf(sentTime(test))}.`);
  return of('not-tested', 'The newest test email is more than 30 days old. Press Send a test email.');
}

/**
 * The tidy-up's choice: the ids of log rows older than 30 days, whatever their status, but never the newest Sent row.
 * @param {any[]} rows @param {Date} [now]
 */
export function logToDelete(rows, now = new Date()) {
  const [newestSent] = rows.filter((row) => row.status === 'Sent').sort((a, b) => sentTime(b) - sentTime(a));
  return rows.filter((row) => row !== newestSent && now.getTime() - sentTime(row) > PROOF_DAYS * 86_400_000).map((row) => row.id);
}
