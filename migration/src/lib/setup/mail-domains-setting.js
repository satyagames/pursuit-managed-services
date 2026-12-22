// Setup's half of the results email (Prompt 75, Phase 7; setup/EmailSendingCard.svelte): the allowed email domains (R2) read from and saved to their
// item of the settings list (PMSAppSettings, AppId `mail-domains`, JSON in its built-in Title, as `site-groups` is kept: one row, made the first time
// it is saved and changed after), and the report files Setup's tidy-up moves to the recycle bin (those made more than 30 days ago). The words and the
// row's text are lib/access/mail-domains.js's. Plain JS with no DOM; Setup imports it (scripts/test-mail-domains-setting.js).
import { DOMAINS_ITEM, domainsOf, domainsRowTitle, mailDomainsAddress } from '../access/mail-domains.js';
import { REPORT_KEEP_DAYS } from '../schema/report-file-rules.js';

const itemsOf = (titles) => `/web/lists/getbytitle('${encodeURIComponent(String(titles.appsettings).replace(/'/g, "''"))}')/items`;

/**
 * The domains' row and the domains it holds (the default, deloitte.com, when there is no row). One read.
 * @param {{ read: (resource: string) => Promise<any> }} api siteApi(dataService) @param {Record<string, string>} titles
 * @returns {Promise<{ domains: string[], row: any }>}
 */
export async function readDomainsSetting(api, titles) {
  const data = await api.read(mailDomainsAddress(titles));
  const row = (data?.results ?? data?.value ?? [])[0] ?? null;
  return { domains: domainsOf(row), row };
}

/**
 * Saves the domains typed (split on commas, semicolons and spaces): adds the row the first time, changes it after. Refused in words, writing nothing,
 * when there is none, when one is not a domain, or when they do not fit the row. Resolves to the list saved.
 * @param {{ write: (method: 'POST' | 'MERGE', resource: string, body: object) => Promise<unknown> }} api @param {Record<string, string>} titles
 * @param {string} text @param {{ Id: number } | null} row the row as read, or null
 */
export async function saveDomainsSetting(api, titles, text, row) {
  const typed = String(text ?? '').split(/[\s,;]+/).filter(Boolean);
  const Title = domainsRowTitle(typed);
  if (row?.Id) await api.write('MERGE', `${itemsOf(titles)}(${row.Id})`, { Title });
  else await api.write('POST', itemsOf(titles), { Title, AppId: DOMAINS_ITEM });
  return JSON.parse(Title).domains;
}

/**
 * The tidy-up's choice: the names of report files made more than 30 days before `now`. A file whose time cannot be read is kept.
 * @param {{ name: string, created?: string }[]} files @param {Date} [now]
 */
export function reportFilesToRecycle(files, now = new Date()) {
  return files.filter((file) => {
    const made = Date.parse(file.created ?? '');
    return Number.isFinite(made) && now.getTime() - made > REPORT_KEEP_DAYS * 86_400_000;
  }).map((file) => file.name);
}
