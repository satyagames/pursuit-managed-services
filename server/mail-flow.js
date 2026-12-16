// The local stand-in for the Power Automate mail flow (Prompt 69, docs/MAIL-FLOW.md). It sends no mail: it does what the flow's recipe says to the
// mail outbox's JSON file and appends each message it "sends" to mail-sent.jsonl beside the data, so a developer and the tests see the panel go from
// Queued to Sent. Two seconds after a row was asked for it claims it (Sending), checks the recipient as the flow does (a person in users.json, or the
// sender for a test; the copy empty or the sender's), then marks it Sent, or Failed with the reason. The local server has no sign-in, so the row's
// RequestedBy stands for SharePoint's Created By.
//
// PMS_MAIL_FLOW chooses what it does: send (the default), fail (every row Failed, with an error) or off (rows stay Queued: the panel's "not confirmed
// yet"). server/index.js runs it every half second.
import { appendFile } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, read, update } from './store.js';

/** How long after the press the stand-in answers. */
export const ANSWER_AFTER_MS = 2_000;
/** The product's name in the footer (APP_NAME, migration/src/lib/common/app-name.ts, which Node cannot load; scripts/test-mail-flow-standin.js holds them equal). */
export const APP_NAME_HERE = 'Pursuit Managed Services';
export const SENT_FILE = path.join(DATA_DIR, 'mail-sent.jsonl');
const REFUSED = 'Not a known person.';

/** The mode PMS_MAIL_FLOW asks for. @param {Record<string, string | undefined>} env */
export const mailFlowMode = (env = process.env) => (['fail', 'off'].includes(String(env.PMS_MAIL_FLOW ?? '').toLowerCase()) ? String(env.PMS_MAIL_FLOW).toLowerCase() : 'send');

const lower = (text) => String(text ?? '').trim().toLowerCase();

/** The flow's recipient check, on the local files. @returns {string} '' when it passes, else why not */
function refusal(row, users) {
  const by = lower(row.requestedBy);
  const to = lower(row.toEmail);
  if (lower(row.ccEmail) && lower(row.ccEmail) !== by) return REFUSED;
  if (row.kind === 'test') return to && to === by ? '' : REFUSED;
  return users.some((user) => lower(user.id) === to || lower(user.email) === to) ? '' : REFUSED;
}

/**
 * One pass: every Queued row asked for at least two seconds before `now` is claimed, checked and answered. Resolves to the ids it answered.
 * @param {{ mode?: string, now?: Date, sentFile?: string }} [options]
 */
export async function runMailFlowOnce({ mode = mailFlowMode(), now = new Date(), sentFile = SENT_FILE } = {}) {
  if (mode === 'off') return [];
  const users = await read('users');
  const mails = [];
  const answered = await update('mailoutbox', (rows) => {
    const done = [];
    for (const row of rows) {
      if (row.status !== 'Queued' || now.getTime() - (Date.parse(row.requestedAt ?? '') || 0) < ANSWER_AFTER_MS) continue;
      row.status = 'Sending';
      const why = mode === 'fail' ? 'The mail flow stand-in was told to fail (PMS_MAIL_FLOW=fail).' : refusal(row, users);
      if (why) {
        Object.assign(row, { status: 'Failed', error: why });
      } else {
        Object.assign(row, { status: 'Sent', sentAt: now.toISOString() });
        mails.push({ at: now.toISOString(), to: row.toEmail, cc: row.ccEmail ?? '', replyTo: row.ccEmail ?? '', subject: row.subject, body: `${row.bodyHtml}<hr>Sent by the ${APP_NAME_HERE} app for ${row.requestedBy}.`, requestId: row.requestId });
      }
      done.push(row.id);
    }
    return done;
  });
  for (const mail of mails) await appendFile(sentFile, `${JSON.stringify(mail)}\n`);
  return answered;
}

/** Runs a pass every `every` ms until the process ends (server/index.js). A pass that fails is logged and the next one tries again. */
export function startMailFlow({ every = 500, mode = mailFlowMode() } = {}) {
  if (mode === 'off') return () => {};
  let busy = false;
  const timer = setInterval(() => {
    if (busy) return;
    busy = true;
    runMailFlowOnce({ mode }).catch((error) => console.error('mail flow stand-in:', error.message)).finally(() => { busy = false; });
  }, every);
  timer.unref?.();
  return () => clearInterval(timer);
}
