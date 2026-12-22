// The results email's allowed domains (Prompt 75, R2): a recipient's address must be one plain address on a domain Setup lists, deloitte.com unless
// a site owner lists more; a subdomain only when it is listed itself. The list is one item of the settings list (PMSAppSettings, AppId
// `mail-domains`, JSON in its built-in Title, as `site-groups` holds the groups: no new column, no new version), which Setup's Email sending card
// writes. The admin page reads it once when the email step opens (readMailDomains), and this file keeps what it read for the page, as
// site-access.js keeps the groups' ids: the email step, the sending (lib/access/mail-send.js) and the write guard (lib/access/guard.js) all ask
// knownDomains(), so the three hold the same list. A list that cannot be read is the default, never more.
//
// Kept apart from results-mail.js (which passes these names on) so that the guard and mail-send.js can ask it without importing the email step's
// words. Plain JS with no DOM; only the admin page and Setup import it (scripts/test-results-mail.js, scripts/test-results-guard.js).
import { selectOf } from '../schema/pms-schema.js';

/** The domains a results email may go to when Setup has listed none (R2). */
export const DEFAULT_DOMAINS = Object.freeze(['deloitte.com']);
/** The settings item (PMSAppSettings, an id of its own, JSON in its Title) that holds the allowed domains, as `site-groups` holds the groups. */
export const DOMAINS_ITEM = 'mail-domains';
/** SharePoint's Title column holds 255 characters. */
const TITLE_MAX = 255;

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
/** One plain address: a local part with no space, list mark, angle bracket, quote or bracket, an @, and a domain of two or more labels. */
export const PLAIN_ADDRESS = /^([^\s@;,<>"()[\]\\]+)@([^\s@;,<>"()[\]\\]+)$/;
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
export function addressDomain(text) {
  const found = PLAIN_ADDRESS.exec(String(text ?? ''));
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
  const domain = addressDomain(text);
  return domain !== null && domains.some((allowed) => lower(allowed) === domain);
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

/** The address that reads the domains' row of the settings list: its own filter, naming its columns. */
export const mailDomainsAddress = (titles) => `/web/lists/getbytitle('${encodeURIComponent(String(titles.appsettings).replace(/'/g, "''"))}')/items?$filter=AppId eq '${DOMAINS_ITEM}'&$top=2&${selectOf('appsettings')},Title`;

let learned = [...DEFAULT_DOMAINS];
/** The domains this page knows: what readMailDomains read, else the default. A copy. */
export const knownDomains = () => [...learned];
/** Keeps a list read from the settings item (an empty or bad one is the default). @param {string[]} domains */
export function learnDomains(domains) {
  const list = (domains ?? []).map(lower).filter((domain) => domain && !domainProblem(domain));
  learned = list.length ? [...new Set(list)] : [...DEFAULT_DOMAINS];
}
/** Back to the default (a test; or a page that must read the row again). */
export function forgetDomains() { learned = [...DEFAULT_DOMAINS]; }

/**
 * Reads the domains' row (one request, on SharePoint) and keeps it; resolves to the list. The local server has no such row: the default. A row
 * that cannot be read is the default too, and says so (`read: false`), so the step can say the list could not be checked.
 * @param {{ isSharePointMode: () => boolean, probeSharePointRead: Function, sharePointListTitles: () => Record<string, string> }} dataService
 * @returns {Promise<{ domains: string[], read: boolean }>}
 */
export async function readMailDomains(dataService) {
  if (!dataService.isSharePointMode()) { forgetDomains(); return { domains: knownDomains(), read: true }; }
  const answer = await dataService.probeSharePointRead(null, mailDomainsAddress(dataService.sharePointListTitles())).catch(() => ({ ok: false }));
  if (!answer.ok) { forgetDomains(); return { domains: knownDomains(), read: false }; }
  const row = (answer.data?.results ?? answer.data?.value ?? [])[0];
  learnDomains(domainsOf(row));
  return { domains: knownDomains(), read: true };
}
