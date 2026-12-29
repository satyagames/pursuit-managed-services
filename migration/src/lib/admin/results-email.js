// The results email step's rules (Prompt 75, Phase 6), which admin/ResultsEmail.svelte draws for Results → Sessions → Download and for Results →
// Dashboard: what a press checks before anything is made, the chosen files stored in the report library under names made from their bytes and
// linked by the names they were made with, the Outlook draft made from what the step holds, and each recipient's line in words (the access email's
// words: sent to the mail server, never "delivered"). The sending itself is lib/access/mail-send.js's sendToEach; the words and the body are
// lib/access/results-mail.js's. Plain JS with no DOM but Blob; only the admin page imports it (scripts/test-results-email-step.js).
import { MAIL_WORDS, mailView } from '../access/mail-send.js';
import { can } from '../access/can.js';
import { ATTACHED, LINKED_BELOW, RESULTS_WORDS, bodyProblem, countProblem, filesProblem, subjectProblem } from '../access/results-mail.js';
import { draftFileName, emlBlob } from '../exports/eml-draft.js';
import { extensionOfName, reportStoredName } from '../exports/report-store.js';

/** A web address typed into the message: a mail program would make it a link, and the guard sends links only to the report library. */
const TYPED_ADDRESS = /[a-z][a-z0-9+.-]*:\/\/|\bwww\./i;
/**
 * Whether the email ways are drawn for a person: signed in, and allowed to export these results (the write guard's own rule for a results email,
 * guard.results). Without it they are left out, never shown switched off.
 * @param {any} access @param {{ clientId?: string, sessionId?: string, date?: string }} target {} for the dashboard's report
 */
export const mayEmailResults = (access, target) => Boolean(access) && can(access, 'results.export', target);

/** The choices under their groups' names, in the order given; choices with no group are one group with no name. @param {any[]} choices */
export function groupsOf(choices) {
  const groups = [];
  for (const choice of choices) {
    const name = choice.group ?? '';
    const found = groups.find((group) => group.name === name);
    if (found) found.choices.push(choice); else groups.push({ name, choices: [choice] });
  }
  return groups;
}

/**
 * "Select all": the files ticked at once, and those that wait for the one question about guests' names (R4).
 * @param {{ key: string, names: boolean }[]} choices @param {{ namesAsked: boolean }} state
 * @returns {{ chosen: string[], ask: string[] }}
 */
export function chooseAll(choices, { namesAsked }) {
  const keys = (list) => list.map((choice) => choice.key);
  return namesAsked ? { chosen: keys(choices), ask: [] } : { chosen: keys(choices.filter((choice) => !choice.names)), ask: keys(choices.filter((choice) => choice.names)) };
}

/** The made files, or a throw in words when one, or all together, are too big to send. @param {{ name: string, blob: Blob }[]} files */
export function sized(files) {
  const problem = filesProblem(files.map((file) => ({ title: file.name, size: file.blob.size })));
  if (problem) throw new Error(problem);
  return files;
}

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

/**
 * What stops a press before anything is made, in words; '' when nothing does. Send needs a recipient and no web address in the text; a draft needs
 * neither (the person sends it from their own mailbox, and fills To there).
 * @param {'send' | 'draft'} how @param {{ recipients: string[], subject: string, text: string, files: number }} step
 */
export function pressProblem(how, { recipients, subject, text, files }) {
  if (how === 'send' && !recipients.length) return RESULTS_WORDS.noRecipients;
  const problem = subjectProblem(subject) || bodyProblem(text) || countProblem(files);
  if (problem) return problem;
  return how === 'send' && TYPED_ADDRESS.test(String(text)) ? MAIL_WORDS.links : '';
}

/**
 * Stores the made files in the report library (one call of the data layer's storeReportFiles, the staff door) and resolves to their links, in order:
 * { title: the name the file was made with, url, size }.
 * @param {{ storeReportFiles: Function }} api @param {{ name: string, blob: Blob }[]} files @param {{ signal?: AbortSignal }} [options]
 */
export async function linksOf(api, files, { signal } = {}) {
  const named = await Promise.all(files.map(async (file) => ({ blob: file.blob, name: reportStoredName(await bytesOf(file.blob), extensionOfName(file.name)) })));
  const stored = await api.storeReportFiles(named, { signal });
  return files.map((file, at) => ({ title: file.name, url: stored[at].url, size: file.blob.size }));
}

/**
 * The Outlook draft: the recipients, the sender's own copy with Copy me, the subject, the text (its "linked below" said as "attached"), the files
 * themselves; and its download name, results-draft-<client>-<date>.eml.
 * @param {{ recipients: string[], copyMe: boolean, sender: string, subject: string, text: string, files: { name: string, mime: string, blob: Blob }[], client: string, date: string, boundary?: string }} step
 */
export async function draftOf({ recipients, copyMe, sender, subject, text, files, client, date, boundary }) {
  const made = await Promise.all(files.map(async (file) => ({ name: file.name, mime: file.mime, bytes: await bytesOf(file.blob) })));
  const blob = emlBlob({ to: recipients, cc: copyMe && sender ? [sender] : [], subject, text: String(text).replace(LINKED_BELOW, ATTACHED), files: made, ...(boundary ? { boundary } : {}) });
  return { blob, name: draftFileName(client, date) };
}

/**
 * One recipient's line: its state (sent, refused, unconfirmed, not-set-up), its icon and its words, from sendToEach's entry.
 * @param {{ address: string, result?: any, refusal?: string }} entry @param {{ now?: Date, timeZone?: string }} [options]
 */
export function recipientLine(entry, { now = new Date(), timeZone } = {}) {
  if (!entry.result) return { state: 'refused', icon: 'alert-triangle', words: entry.refusal ?? MAIL_WORDS.noReason };
  const view = mailView(entry.result, { now, timeZone });
  return { state: view.state, icon: view.icon, words: view.words };
}
