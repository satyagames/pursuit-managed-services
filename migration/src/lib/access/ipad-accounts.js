// The iPad accounts (Prompt 74, decision E2): the accounts the guests' iPads are signed in with, named by a site owner on Setup. Each is a member of
// PMS participants and nothing else: no role in People, no other PMS group, never a Super admin. Their names are one item of the settings list with a
// key of its own (AppId `ipad-accounts`, a JSON list in its built-in Title, as `site-groups` is kept: no new column, no new version). An account is
// named by its email in lower case, or by its sign-in name when it has no email.
//
// The admin page asks whether the person who opened it is one of them and shows No access if so, even when a role exists: a guard, not the boundary.
// The boundary is the lists' own permissions (lib/setup/list-permissions.js). Plain JS with no DOM; the admin page and Setup import it, the
// participant page never does.
import { selectOf } from '../schema/pms-schema.js';

/** The AppId of the settings list's item that holds the iPad accounts. */
export const IPAD_ACCOUNTS_ITEM = 'ipad-accounts';
/** The longest text SharePoint's Title column keeps. */
export const TITLE_MAX = 255;

const lower = (value) => String(value ?? '').trim().toLowerCase();
const results = (data) => (Array.isArray(data) ? data : data?.results ?? data?.value ?? []);

/** The address that reads the item: its own filter, naming its columns. */
export const ipadAccountsAddress = (titles) => `/web/lists/getbytitle('${encodeURIComponent(String(titles.appsettings).replace(/'/g, "''"))}')/items?$filter=AppId eq '${IPAD_ACCOUNTS_ITEM}'&$top=2&${selectOf('appsettings')},Title`;

/** How an account is named in the item: its email in lower case, else its sign-in name. @param {{ email?: string, loginName?: string, login?: string }} account */
export const accountKey = (account) => lower(account?.email) || lower(account?.loginName ?? account?.login);

/** The accounts an item names, in lower case; none when it is missing or is not a list of names. @param {{ Title?: string } | null | undefined} row @returns {string[]} */
export function accountsOfRow(row) {
  try {
    const found = JSON.parse(row?.Title ?? '');
    return Array.isArray(found) ? [...new Set(found.filter((each) => typeof each === 'string' && each.trim()).map(lower))] : [];
  } catch { return []; }
}

/** The text the item's Title holds. @param {string[]} keys */
export const accountsRowTitle = (keys) => JSON.stringify([...new Set(keys.map(lower).filter(Boolean))]);

/**
 * Whether a signed-in person, or a member of a group as SharePoint lists it, is one of the named accounts: by the email, by the whole sign-in name, or
 * by the sign-in name's last part (a claim ends in the account's own name).
 * @param {{ email?: string, key?: string | null, loginName?: string, Email?: string, LoginName?: string } | null | undefined} person @param {string[]} keys
 */
export function isIpadAccount(person, keys) {
  if (!person || !keys?.length) return false;
  const login = lower(person.loginName ?? person.LoginName);
  const names = [lower(person.email ?? person.Email), lower(person.key), login, login.split('|').at(-1)].filter(Boolean);
  return keys.some((key) => names.includes(lower(key)));
}

/**
 * The named accounts, for the admin page's sign-in: one read of the item. Never throws: a site with no such item, lists Setup has not made, or a
 * refused read all answer none (the page then decides by the roles alone, as before this guard).
 * @param {{ probeSharePointRead: Function, sharePointListTitles: () => Record<string, string> }} dataService @returns {Promise<string[]>}
 */
export async function readIpadAccounts(dataService) {
  try {
    const answer = await dataService.probeSharePointRead(null, ipadAccountsAddress(dataService.sharePointListTitles()));
    return answer?.ok ? accountsOfRow(results(answer.data)[0]) : [];
  } catch { return []; }
}
