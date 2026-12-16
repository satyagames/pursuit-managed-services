// The access email's Send (Prompt 69): a row in the mail outbox (PMSMailOutbox) that one Power Automate flow, the site owner's, sends from its owner's
// mailbox and marks Sent or Failed (docs/MAIL-FLOW.md). This file queues a message, reads its row, says each state in words, decides when the panel
// reads again and when Send again is offered, says Setup's card state, picks what its tidy-up deletes and writes the flow's recipe. The page's checks
// here stop honest mistakes; the flow's checks are the boundary, for anyone who can write the list skips these. Not SharePoint's SendEmail (retired
// for custom callers, 31 Oct 2025) and not Microsoft Graph (an app registration, a token library and an outside address).
//
// The data service is handed in (`api`), as lib/admin/admin-today.js is, so the participant page carries none of this: it uses addAccessRecord and
// readLists, which the data layer has, and readAccessRows for the recipient's PMSUsers row. Plain JS with no DOM (scripts/test-mail-queue.js); only
// the admin page and Setup import it. The product's name is handed in (APP_NAME, lib/common/app-name.ts, which Node cannot load).
import { AccessDenied } from './access-denied.js';
import { ACCESS_EMAIL_DETAIL, KINDS } from './access-message.js';
import { can } from './can.js';

/** What a row's Kind may say: an access message's kind, or Setup's test. */
export const MAIL_KINDS = Object.freeze([...KINDS, 'test']);
/** What a row's Status may say: the app writes Queued; the flow writes Sending (it has claimed the row), then Sent or Failed. */
export const MAIL_STATUS = Object.freeze(['Queued', 'Sending', 'Sent', 'Failed']);
export const SUBJECT_MAX = 200;
export const BODY_MAX = 8_000;
/** The second net: the same kind and subject to the same person, Queued or Sending, within this long, is already on its way. */
export const DUPLICATE_MS = 120_000;
/** How long the panel reads a pending row before it says "not confirmed yet". A flow SharePoint starts normally runs within a minute, now and then several. */
export const WATCH_MS = 180_000;
/** Send again on a Sent row: after two minutes. On a row still Queued or Sending: after ten (sooner would double-mail a flow that is only late). */
export const AGAIN_AFTER_SENT_MS = 120_000;
export const AGAIN_AFTER_PENDING_MS = 600_000;
/** Setup's card: a Sent row this recent proves the flow works; the tidy-up deletes Sent rows older than this. */
export const PROOF_DAYS = 30;
/** The audit line's Detail for a press of Send (the flow's result lives on the row). */
export const ACCESS_EMAIL_QUEUED = ACCESS_EMAIL_DETAIL.queued;

/** The words of the panel and of Setup's test (rule 10: user-visible). */
export const MAIL_WORDS = Object.freeze({
  explain: 'Send puts the message in the mail queue; it normally arrives within a minute, and you are copied. Open email draft sends it from your own mail program instead.',
  sending: 'Sending...',
  queued: 'Queued. It should arrive within a minute.',
  late: 'Not confirmed yet. The mail flow may be slow or off, and the message may still arrive. Check before you send it again. Open email draft is the fallback.',
  notSetUp: 'Email sending is not set up on this site yet.',
  denied: 'Your access does not allow sending this.',
  duplicate: 'This message is already on its way.',
  unknown: 'This person is not in People with this email address, so the app does not send to it. Use Open email draft instead.',
  again: 'Send again sends a second copy.',
  noReason: 'the mail flow gave no reason',
});

const lower = (text) => String(text ?? '').trim().toLowerCase();
const refused = (words, code) => Object.assign(new Error(words), { code });
const timeOf = (row) => Date.parse(row?.requestedAt ?? '') || 0;
const pending = (row) => row?.status === 'Queued' || row?.status === 'Sending';

/** A new RequestId: made once for each press of Send. */
export const newRequestId = () => globalThis.crypto.randomUUID();

/**
 * Setup's test: to the signed-in person's own address alone, no copy.
 * @param {any} access @param {{ requestId?: string, appName?: string }} [options]
 */
export function testMail(access, { requestId = newRequestId(), appName = 'the app' } = {}) {
  const email = lower(access?.person?.email);
  return {
    requestId, kind: 'test', person: { key: access?.person?.key ?? email, email }, cc: '', subject: `A test email from ${appName}`,
    bodyHtml: `This is a test of ${appName}'s email sending, sent from Setup. If you can read it, the mail flow works.`,
  };
}

/**
 * Queues one message: one Queued row, returned. A second call with the same `requestId` returns the row the first made (and a 409 on its AppId is read
 * back); the same kind and subject to the same person, still Queued or Sending, within two minutes, is refused as already on its way. Refuses, in words
 * and a `code`, a person who is not in PMSUsers at that stored address ('unknown-person'; a test goes only to the sender), a copy to anyone but the
 * sender ('cc'), a long subject or body ('too-long'), a kind it does not know ('kind'); and anyone without team.assign (AccessDenied) before it reads.
 * @param {{ readAccessRows: Function, readLists: Function, addAccessRecord: Function }} api the data service
 * @param {any} access the signed-in person's access
 * @param {{ requestId: string, kind: string, person: { key: string, email: string }, cc?: string, subject: string, bodyHtml: string, requestedBy?: string }} message
 * @param {{ now?: Date }} [options]
 */
export async function queueMail(api, access, { requestId, kind, person, cc = '', subject, bodyHtml, requestedBy = access?.person?.key ?? '' }, { now = new Date() } = {}) {
  if (!can(access, 'team.assign', {}, { now })) throw new AccessDenied('team.assign');
  if (!MAIL_KINDS.includes(kind)) throw refused(`"${kind}" is not a kind of message.`, 'kind');
  if (!requestId) throw refused('A message needs its RequestId.', 'kind');
  const sender = lower(access?.person?.email);
  const toEmail = lower(person?.email);
  const ccEmail = lower(cc);
  if (ccEmail && ccEmail !== sender) throw refused('The copy goes to you or to no one.', 'cc');
  if (!String(subject ?? '').trim() || String(subject).length > SUBJECT_MAX || String(bodyHtml ?? '').length > BODY_MAX) throw refused('This message is too long to send. Shorten it, or use Open email draft.', 'too-long');
  if (kind === 'test') {
    if (!toEmail || toEmail !== sender) throw refused(MAIL_WORDS.unknown, 'unknown-person');
  } else {
    const { user } = await api.readAccessRows(person.key);
    if (!user || !toEmail || ![lower(user.email), lower(user.id)].includes(toEmail)) throw refused(MAIL_WORDS.unknown, 'unknown-person');
  }
  const [mine, toThem] = await api.readLists([{ list: 'mailoutbox', where: { requestId } }, { list: 'mailoutbox', where: { toEmail } }]);
  if (mine[0]) return mine[0];
  if (toThem.some((row) => pending(row) && row.kind === kind && row.subject === subject && Math.abs(now.getTime() - timeOf(row)) < DUPLICATE_MS)) throw refused(MAIL_WORDS.duplicate, 'duplicate');
  const row = {
    id: `mail-${requestId}`, requestId, toEmail, ccEmail, subject, bodyHtml, kind, targetUser: person.key, requestedBy, requestedAt: now.toISOString(), status: 'Queued',
  };
  try {
    return (await api.addAccessRecord('mailoutbox', row)) ?? row;
  } catch (error) {
    if (/** @type {any} */ (error)?.status !== 409) throw error;
    const [again] = await api.readLists([{ list: 'mailoutbox', where: { requestId } }]);
    if (again[0]) return again[0];
    throw error;
  }
}

/**
 * One row's status: one indexed read naming its columns (Status, SentAt, Error). Null when the row is not there (or this person may not read it).
 * @param {{ readLists: Function }} api @param {string} id
 * @returns {Promise<{ id: string, status: string, sentAt: string, error: string } | null>}
 */
export async function readMailStatus(api, id) {
  const [[row]] = await api.readLists([{ list: 'mailoutbox', where: { id }, columns: ['id', 'status', 'sentAt', 'error'], top: 1 }]);
  return row ? { id: row.id, status: row.status ?? '', sentAt: row.sentAt ?? '', error: row.error ?? '' } : null;
}

/**
 * Setup's list: the newest rows first, at most `top`, of those asked for since `since` (all when left out). Setup reads the list whole (a site owner
 * reads every row; the tidy-up keeps it short).
 * @param {{ listAccessRecords: Function }} api @param {{ since?: Date | null, top?: number }} [options]
 */
export async function listMail(api, { since = null, top = 20 } = {}) {
  const rows = await api.listAccessRecords('mailoutbox');
  return rows.filter((row) => !since || timeOf(row) >= since.getTime()).sort((a, b) => timeOf(b) - timeOf(a)).slice(0, top);
}

/**
 * How long until the panel reads its row again, `elapsed` ms after the press: at 3, 6 and 10 seconds, then every 10, and never after 3 minutes (null).
 * The panel's timer (lib/common/page-watch.ts) also sends nothing while the tab is not shown, and stops when the panel closes.
 * @param {number} elapsed
 */
export function nextMailWait(elapsed) {
  if (elapsed >= WATCH_MS) return null;
  const marks = [3_000, 6_000, 10_000];
  const next = marks.find((mark) => mark > elapsed) ?? (Math.floor(elapsed / 10_000) + 1) * 10_000;
  return Math.min(next, WATCH_MS) - elapsed;
}

/** "10:42", 24-hour, in the browser's zone (`timeZone` for the tests). */
const clock = (iso, timeZone) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });

/**
 * The panel's view of a row: its state ('pending', 'sent', 'failed' or 'late'), its words, its icon's name, whether Send again is offered, and the line
 * beside Send again. `queuedAt` is when the press was (the row's RequestedAt by default).
 * @param {{ toEmail?: string, status: string, sentAt?: string, error?: string, requestedAt?: string }} row
 * @param {{ now?: Date, queuedAt?: number, timeZone?: string }} [options]
 */
export function mailView(row, { now = new Date(), queuedAt = timeOf(row), timeZone = undefined } = {}) {
  const age = now.getTime() - queuedAt;
  if (row.status === 'Sent') {
    const sentAt = Date.parse(row.sentAt ?? '') || queuedAt;
    const again = now.getTime() - sentAt >= AGAIN_AFTER_SENT_MS;
    return { state: 'sent', icon: 'check-circle', words: `Sent to ${row.toEmail} at ${clock(new Date(sentAt).toISOString(), timeZone)}.`, sendAgain: again, note: again ? MAIL_WORDS.again : '' };
  }
  if (row.status === 'Failed') {
    const reason = String(row.error ?? '').trim().replace(/[.\s]+$/, '') || MAIL_WORDS.noReason;
    return { state: 'failed', icon: 'alert-triangle', words: `Not sent: ${reason}.`, sendAgain: true, note: MAIL_WORDS.again };
  }
  const again = age >= AGAIN_AFTER_PENDING_MS;
  if (age >= WATCH_MS) return { state: 'late', icon: 'clock', words: MAIL_WORDS.late, sendAgain: again, note: again ? MAIL_WORDS.again : '' };
  return { state: 'pending', icon: 'clock', words: MAIL_WORDS.queued, sendAgain: false, note: '' };
}

/** The words for what stopped a press of Send: the list missing or refused, access, the queue's own refusals, or what went wrong. @param {any} error */
export function refusalWords(error) {
  if (error?.code === 'access-denied') return MAIL_WORDS.denied;
  if (/^PMS-LST-/.test(String(error?.code ?? '')) || error?.status === 404 || error?.status === 403) return MAIL_WORDS.notSetUp;
  if (['unknown-person', 'duplicate', 'cc', 'too-long', 'kind'].includes(error?.code)) return error.message;
  return `Not sent: ${String(error?.message ?? error).replace(/^SharePoint \(\d+\):\s*/, '').replace(/[.\s]+$/, '')}. Open email draft is the fallback.`;
}

const STATE_WORDS = Object.freeze({ 'not-set-up': 'Not set up', waiting: 'Waiting for the flow', ready: 'Ready', failing: 'Failing' });
const AREA_OF = Object.freeze({ 'not-set-up': 'optional', waiting: 'optional', ready: 'ready', failing: 'attention' });

/**
 * Setup's Email sending card, from the outbox's rows (null: the list is not there): Not set up, Waiting for the flow (no Sent row in 30 days), Ready
 * (a Sent row in the last 30 days, a test's or any), Failing (the newest finished row Failed). `area` is the rail's word: ready, attention or optional.
 * @param {any[] | null} rows @param {Date} [now]
 */
export function emailSendingState(rows, now = new Date()) {
  const of = (state, words) => ({ state, word: STATE_WORDS[state], area: AREA_OF[state], words });
  if (!rows) return of('not-set-up', 'Apply the lists first.');
  const newest = [...rows].sort((a, b) => timeOf(b) - timeOf(a));
  const finished = newest.find((row) => row.status === 'Sent' || row.status === 'Failed');
  if (finished?.status === 'Failed') return of('failing', `The newest message was not sent: ${String(finished.error ?? '').trim() || MAIL_WORDS.noReason}`);
  const proof = newest.find((row) => row.status === 'Sent' && now.getTime() - (Date.parse(row.sentAt ?? '') || timeOf(row)) < PROOF_DAYS * 86_400_000);
  if (proof) return of('ready', `A message was sent on ${new Date(Date.parse(proof.sentAt ?? '') || timeOf(proof)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}.`);
  return of('waiting', 'No message has been sent in the last 30 days. Build the flow below, then press Send a test email.');
}

/**
 * The tidy-up's choice: the ids of Sent rows sent more than 30 days ago, never a Queued, Sending or Failed one, and never the newest Sent row (so the
 * card does not fall back to Waiting).
 * @param {any[]} rows @param {Date} [now]
 */
export function sentToDelete(rows, now = new Date()) {
  const sentAt = (row) => Date.parse(row.sentAt ?? '') || timeOf(row);
  const sent = rows.filter((row) => row.status === 'Sent').sort((a, b) => sentAt(b) - sentAt(a));
  const old = new Set(sent.slice(1).filter((row) => now.getTime() - sentAt(row) > PROOF_DAYS * 86_400_000));
  return rows.filter((row) => old.has(row)).map((row) => row.id);
}

/**
 * The flow's recipe, step by step, with this copy's site and list titles filled in (docs/MAIL-FLOW.md says the same). `domain`: the organisation's
 * mail domain, when the site owner typed one, for the optional last check.
 * @param {{ siteUrl: string, titles: Record<string, string>, domain?: string, appName?: string }} where
 * @returns {{ title: string, words: string }[]}
 */
export function flowRecipe({ siteUrl, titles, domain = '', appName = 'PMS' }) {
  const to = "toLower(triggerOutputs()?['body/ToEmail'])";
  const by = "toLower(triggerOutputs()?['body/Author/Email'])";
  const cc = "toLower(coalesce(triggerOutputs()?['body/CcEmail'], ''))";
  const failure = "take(coalesce(first(body('Find_the_failure'))?['outputs']?['body']?['message'], first(body('Find_the_failure'))?['error']?['message'], 'The flow failed without a message.'), 500)";
  return [
    { title: 'Make the flow', words: `Power Automate > Create > Automated cloud flow. Trigger: SharePoint, When an item is created. Site address: ${siteUrl}. List name: ${titles.mailoutbox}.` },
    { title: 'One at a time', words: 'In the trigger\'s Settings, turn Concurrency control on and set its degree of parallelism to 1, so mail leaves one message at a time, in order, under Exchange\'s per-minute limit.' },
    { title: 'Claim the row', words: 'Add a Condition: Status is equal to Queued. If no, stop (Terminate, Succeeded). If yes, Update item: Status = Sending. A run that is retried or doubled then finds Sending and sends nothing.' },
    { title: 'Try and Catch', words: 'Put the next three steps in a Scope named Try. Add a second Scope named Catch, and in its Configure run after tick "has failed" and "has timed out" on Try.' },
    {
      title: 'Check the recipient (the only real guard)',
      words: `Anyone who can write ${titles.mailoutbox} can skip the page's checks, so the flow checks again. Kind test: allowed only when ${to} equals ${by} (the row's Created By). Any other kind: Get items from ${titles.users}, Filter Query AppId eq '@{replace(${to}, '''', '''''')}' (AppId is the person's email in lower case; the doubled apostrophe keeps an address like o'brien@ from breaking the filter), Top Count 1; the count must be 1. A person who was turned off keeps their ${titles.users} row, so a removal or turn-off notice passes the same check (${titles.auditlog} is not needed). ${cc} must be empty or equal ${by}.${domain ? ` Optional: ${to} ends with @${domain}.` : ' Optional: ToEmail ends with your organisation\'s domain.'} When a check fails: Update item Status = Failed, Error = Not a known person., then Terminate (Cancelled). Do not Terminate as Failed first: Terminate ends the whole run, so Catch would never record it.`,
    },
    { title: 'Send it', words: `Office 365 Outlook, Send an email (V2): To ToEmail; Cc CcEmail; Reply To CcEmail (a reply goes to the sender, not to the flow's owner); Subject Subject; Body BodyHtml followed by <hr>Sent by the ${appName} app for @{triggerOutputs()?['body/Author/DisplayName']}. (the flow adds it, so a message never claims to come from someone else); Is HTML Yes; leave From (Send as) empty, so it goes from the flow owner's own mailbox.` },
    { title: 'Mark it Sent', words: 'Update item: Status = Sent, SentAt = utcNow().' },
    { title: 'Record a failure', words: `In Catch: Filter array named Find_the_failure, From result('Try'), where item()?['status'] is equal to Failed. Then Update item: Status = Failed, Error = ${failure}. Never read the error from the send action's own body: when another action failed it is empty.` },
    { title: 'Who owns it', words: `The flow's owner needs Full Control on ${titles.mailoutbox} and Read on ${titles.users}. Turn the flow on, and add a co-owner so mail does not stop when one person leaves. The Outlook connection belongs to its owner and expires when their password or sign-in changes: open the flow, fix the connection, and this card shows Failing until then.` },
    { title: 'Test it', words: 'Press Send a test email, below. It should say Sent within a minute, and the message should be in your Inbox.' },
  ];
}

/** The limits, in plain words, for the card and docs/MAIL-FLOW.md. */
export const MAIL_LIMITS = Object.freeze([
  'Mail is sent from the flow owner\'s mailbox, with a line saying who it was sent for, and a copy to the sender.',
  'A data-loss-prevention policy may block the Outlook connector: the card then stays on Waiting for the flow, and Open email draft and Copy message still work.',
  'A message goes only to people already in People, and a test only to the person who sends it.',
  'The flow, not this app, decides delivery: Sent means Outlook accepted it.',
]);
