// The results email's rules and words (Prompt 75): Results → Sessions → Download and Results → Dashboard send a session's files, or the dashboard's
// report, by email. SharePoint Server's only mail call (SendEmail, lib/data/mail.js) carries no attachment, so Send stores the files in the report
// library (PMSReportFiles, readable by PMS staff and PMS leadership only) and emails each recipient links to them; Open as Outlook draft
// (lib/exports/eml-draft.js) attaches the files themselves to a draft the person sends from their own mailbox. docs/MAIL.md, "Results email".
//
// This file holds what both ways share: who a message may go to (one plain address each, on a domain Setup lists, R2: deloitte.com unless the owner
// lists more; a subdomain only when it is listed itself), the subject and body it starts with (no guest's name, rule 7), how the edited body becomes
// HTML (every character escaped, line breaks kept, links made only from the app's own file links, so nothing typed can add markup or a header), the
// limits on files, the allowed domains' settings item, and who can open the links (from People). Plain JS with no DOM; only the admin page and Setup
// import it (scripts/test-results-mail.js). The sending is lib/access/mail-send.js's, extended for the kind `results`.
import { BODY_MAX, SUBJECT_MAX } from './mail-send.js';
import { desiredGroups } from './site-access.js';

export { BODY_MAX, SUBJECT_MAX };
/** The domains a results email may go to when Setup has listed none (R2). */
export const DEFAULT_DOMAINS = Object.freeze(['deloitte.com']);
/** The settings item (PMSAppSettings, an id of its own, JSON in its Title) that holds the allowed domains, as `site-groups` holds the groups. */
export const DOMAINS_ITEM = 'mail-domains';
/** SharePoint's Title column holds 255 characters. */
const TITLE_MAX = 255;
export const RECIPIENTS_MAX = 10;
export const FILES_MAX = 6;
export const FILE_MAX = 25 * 1024 * 1024;
export const TOTAL_MAX = 40 * 1024 * 1024;

/** The words of the email step (rule 10: user-visible). */
export const RESULTS_WORDS = Object.freeze({
  modes: 'Send emails a link. Open as Outlook draft attaches the files themselves.',
  linksWho: 'The links open for people with access to the results site (PMS staff and PMS leadership), with their own sign-in.',
  draftWhere: 'The draft opens as a message in Outlook for Windows (the desktop app). The new Outlook, Outlook on the web and Mac Mail may open it as a file instead.',
  draftNoTo: 'No recipients: fill in To in Outlook. The address check does not run on a draft with no recipients.',
  noSubject: 'Write a subject.',
  subjectLong: 'The subject must be one line of at most 200 characters.',
  bodyLong: 'This message is too long to send. Shorten it.',
  noFiles: 'Choose at least one file.',
  noRecipients: 'Add at least one recipient.',
  namesAsk: 'This file includes guests\' names. Send it to these recipients?',
  namesTag: 'Includes names',
  namesHidden: 'Names hidden: guests are Guest 1, Guest 2 in this file.',
  making: (at, of, name) => `Preparing file ${at} of ${of}: ${name}...`,
  storing: (at, of) => `Storing file ${at} of ${of} in the results site...`,
  stopped: 'Stopped. Nothing was sent.',
  draftMade: (name) => `Saved ${name}. Open it in Outlook and press Send there.`,
  cannotCheck: 'The app could not check who can open the links.',
  cannotOpen: (who) => `${who} can't open the links: they don't have access to the results site.`,
  sendAnyway: 'Send anyway',
  draftInstead: 'Send an Outlook draft instead',
  againUnconfirmed: (addresses) => `Could not confirm the message to ${addresses}. Send again may send a second copy. Send again?`,
});

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
/** One plain address: a local part with no space, list mark, angle bracket, quote or bracket, an @, and a domain of two or more labels. */
const ADDRESS = /^([^\s@;,<>"()[\]\\]+)@([^\s@;,<>"()[\]\\]+)$/;
const lower = (text) => String(text ?? '').trim().toLowerCase();

/** What is wrong with a domain, in words; '' when it is one. @param {string} text */
export function domainProblem(text) {
  const domain = String(text ?? '').trim().toLowerCase();
  if (!domain) return 'Write a domain, such as deloitte.com.';
  const labels = domain.split('.');
  if (domain.length > 253 || labels.length < 2 || !labels.every((label) => label.length <= 63 && LABEL.test(label)) || /^\d+$/.test(labels.at(-1))) {
    return `"${String(text).trim()}" is not a domain. Write it like deloitte.com, with no @ and no dot at the end.`;
  }
  return '';
}

/** The domain of one plain address, lower-cased, or null when the text is not one plain address. @param {string} text */
function domainOf(text) {
  const found = ADDRESS.exec(String(text ?? ''));
  if (!found) return null;
  const domain = found[2].toLowerCase();
  return domainProblem(domain) ? null : domain;
}

/**
 * Whether `text` is one plain address on one of `domains` (R2): the domain itself, in any case, never a look-alike (`deloitte.com.evil.test`,
 * `evil-deloitte.com`), a trailing dot, a display name, two addresses or anything with a space or a line break.
 * @param {string} text @param {readonly string[]} domains
 */
export function matchesDomain(text, domains) {
  const domain = domainOf(text);
  return domain !== null && domains.some((allowed) => lower(allowed) === domain);
}

/**
 * The To box's text as recipients: split on commas, semicolons, spaces and line breaks, trimmed, the domain lower-cased (the local part kept),
 * a repeat dropped, at most 10 counting `already` (the chips there). Each refused piece has its words.
 * @param {string} text @param {readonly string[]} domains @param {{ already?: string[] }} [options]
 * @returns {{ ok: string[], bad: { text: string, why: string }[] }}
 */
export function parseRecipients(text, domains, { already = [] } = {}) {
  const ok = [];
  const bad = [];
  const seen = new Set(already.map(lower));
  for (const piece of String(text ?? '').split(/[,;\s]+/).map((part) => part.trim()).filter(Boolean)) {
    const found = ADDRESS.exec(piece);
    const domain = domainOf(piece);
    if (!found || domain === null) { bad.push({ text: piece, why: 'is not one email address' }); continue; }
    if (!domains.some((allowed) => lower(allowed) === domain)) { bad.push({ text: piece, why: `is not on an allowed domain: ${domains.join(', ')}` }); continue; }
    const address = `${found[1]}@${domain}`;
    if (seen.has(lower(address))) continue;
    if (seen.size >= RECIPIENTS_MAX) { bad.push({ text: piece, why: `is one more than the ${RECIPIENTS_MAX} an email may go to` }); continue; }
    seen.add(lower(address));
    ok.push(address);
  }
  return { ok, bad };
}

/** The allowed domains from the settings item's row (its Title, or the local server's `title`): the default when it is missing, unreadable or empty. @param {any} row */
export function domainsOf(row) {
  try {
    const stored = JSON.parse(String(row?.Title ?? row?.title ?? ''))?.domains;
    const domains = Array.isArray(stored) ? stored.map(lower).filter((domain) => !domainProblem(domain)) : [];
    return domains.length ? [...new Set(domains)] : [...DEFAULT_DOMAINS];
  } catch {
    return [...DEFAULT_DOMAINS];
  }
}

/** The settings item's Title for a list of domains; throws in words when one is not a domain, when there is none, or when they do not fit. @param {string[]} domains */
export function domainsRowTitle(domains) {
  const list = [...new Set(domains.map(lower).filter(Boolean))];
  if (!list.length) throw new Error('List at least one domain.');
  for (const domain of list) { const problem = domainProblem(domain); if (problem) throw new Error(problem); }
  const title = JSON.stringify({ domains: list });
  if (title.length > TITLE_MAX) throw new Error('There are too many domains to keep. Remove one.');
  return title;
}

/** "Lee, Ada" (SharePoint's) as "Ada Lee"; an address as it is. @param {string} name */
const signed = (name) => {
  const text = String(name ?? '').trim();
  if (!text.includes(',') || text.includes('@')) return text;
  return `${text.slice(text.indexOf(',') + 1).trim()} ${text.slice(0, text.indexOf(',')).trim()}`.trim();
};
const oneLine = (text) => String(text ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * The subject a message starts with: one line, at most 200 characters.
 * @param {'session' | 'dashboard'} kind @param {string} client @param {string} what the session (its title and day) or the dashboard's window
 */
export function defaultSubject(kind, client, what) {
  const words = kind === 'dashboard' ? `Leadership dashboard report: ${oneLine(what)}` : `Results: ${[oneLine(client), oneLine(what)].filter(Boolean).join(', ')}`;
  return words.slice(0, SUBJECT_MAX);
}

/** The sentence of the default body that the draft says otherwise (its files are attached, not linked). */
export const LINKED_BELOW = 'The files are linked below.';
export const ATTACHED = 'The files are attached.';

/**
 * The body a message starts with, as plain text the person may edit: it names the client, the session (or the dashboard's window) and the sender,
 * says the files are linked below, and names no guest (rule 7).
 * @param {{ kind: 'session' | 'dashboard', client?: string, session: string, sender: string, appName: string }} input
 */
export function defaultBody({ kind, client = '', session, sender, appName }) {
  const who = signed(sender) || 'A colleague';
  const what = kind === 'dashboard' ? `the leadership dashboard report for ${oneLine(session)}` : `the results of ${oneLine(session)} for ${oneLine(client)}`;
  return `Hello,\n\n${who} has shared ${what} from ${appName}. ${LINKED_BELOW} Open them with your Deloitte sign-in; they open for people with access to the results site.\n\n${who}`;
}

const escapeHtml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A size in words: "2 KB", "1.4 MB". @param {number} bytes */
export function sizeWords(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024 * 1024) return `${Math.max(1, Math.round(size / 1024))} KB`;
  return `${(size / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
}

/**
 * The links of stored files: the report library's address and each file's stored name.
 * @param {{ name: string, title: string, size: number }[]} files @param {string} folderUrl the library's address, with no slash at the end
 */
export const fileLinks = (files, folderUrl) => files.map((file) => ({ title: file.title, url: `${String(folderUrl).replace(/\/+$/, '')}/${encodeURIComponent(file.name)}`, size: file.size }));

/**
 * The message's HTML: the person's text with every character escaped and its line breaks kept, then a list of the file links (escaped too). A link is
 * made only from `links`, never from the text, so nothing typed can add markup, a link or a header.
 * @param {string} text @param {{ title: string, url: string, size: number }[]} [links]
 */
export function bodyHtml(text, links = []) {
  const safe = escapeHtml(text).replace(/\r?\n/g, '<br>');
  if (!links.length) return safe;
  return `${safe}<br><br><ul>${links.map((link) => `<li><a href="${escapeHtml(link.url)}">${escapeHtml(link.title)}</a> (${sizeWords(link.size)})</li>`).join('')}</ul>`;
}

/** What is wrong with a subject, in words; ''. @param {string} subject */
export function subjectProblem(subject) {
  const text = String(subject ?? '');
  if (!text.trim()) return RESULTS_WORDS.noSubject;
  return text.length > SUBJECT_MAX || /[\r\n]/.test(text) ? RESULTS_WORDS.subjectLong : '';
}

/** What is wrong with a body (the text, or the HTML it becomes), in words; ''. @param {string} body */
export const bodyProblem = (body) => (String(body ?? '').length > BODY_MAX ? RESULTS_WORDS.bodyLong : '');

/** How many files were chosen, refused before anything is made. @param {number} count */
export function countProblem(count) {
  if (count < 1) return RESULTS_WORDS.noFiles;
  return count > FILES_MAX ? `Choose at most ${FILES_MAX} files.` : '';
}

/** The made files' sizes, refused before anything is stored or sent. @param {{ title: string, size: number }[]} files */
export function filesProblem(files) {
  const big = files.find((file) => file.size > FILE_MAX);
  if (big) return `${big.title} is over 25 MB, too big to send. Download it instead.`;
  return files.reduce((sum, file) => sum + file.size, 0) > TOTAL_MAX ? 'These files come to more than 40 MB together. Send fewer files.' : '';
}

/**
 * The recipients who cannot open the links: the report library is read by PMS staff and PMS leadership, so a recipient can when they are in People,
 * Active, with a current role that puts them in one of those groups (lib/access/site-access.js desiredGroups). The words name them (their name in
 * People, else the address) and no pronoun but "they".
 * @param {string[]} addresses @param {{ users: any[], assignments: any[] }} people @param {Date} [now]
 */
export function whoCannotOpen(addresses, { users, assignments }, now = new Date()) {
  const byAddress = new Map();
  for (const user of users) for (const key of [lower(user.email), lower(user.id)]) if (key) byAddress.set(key, user);
  return addresses.filter((address) => {
    const user = byAddress.get(lower(address));
    return !user || (user.status ?? 'Active') === 'Disabled' || !desiredGroups(user, assignments, now).some((group) => group === 'staff' || group === 'leadership');
  }).map((address) => ({ address, words: RESULTS_WORDS.cannotOpen(signed(byAddress.get(lower(address))?.name) || address) }));
}
