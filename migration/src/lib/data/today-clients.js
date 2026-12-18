// The admin's Today and Clients screens (dataService.js section 5; Phase 17 cut it out unchanged): several list reads in one request
// (readLists, which the content and guest parts use too). Reads any list by equality filters; writes nothing. (Go live is
// records.js's goLive, Prompt 72.)

import { LISTS } from '../schema/pms-schema.js';
import { nextOf, rowsIn } from './encoding.js';
import { currentAccessGuard, request, sharePoint, spDecode, spPages, spReadTogether } from './core.js';
import { localFilter, spItemsAddress } from './common.js';
import { notMade, versionFirst, versioned } from './records.js';

// ============================================================================
// 5. The admin's Today and Clients screens
// ============================================================================
// Added for Phase 5 (migration/src/admin/AdminToday.svelte and AdminClients.svelte, through
// migration/src/lib/admin/admin-today.js and admin-clients.js). No new SharePoint column is used: every figure the screens
// show (participants, live since, last live date, activity counts) is derived from what exists.

/**
 * Several list reads, answered together. `queries` is [{ list, where? }], where `where` holds the
 * same equality filters queryItems() takes: a value matches itself, an array matches any of its
 * values (readLists([{ list: 'tracks', where: { sessionId: 's1' } }, { list: 'clients' }])).
 * Resolves to one array of records per query, in order. A filter with no values matches nothing and
 * sends nothing.
 *
 * On SharePoint the reads travel as ONE $batch request (reads only; the same envelope as a QR
 * scan's), and one by one, as plain reads, where the site cannot batch: it may cost requests, never
 * a failed screen. Locally they are plain reads side by side. The Responses list is not offered:
 * a participant's answers have readers of their own.
 */
export async function readLists(queries) {
  const wanted = queries.map(({ list, where = {}, columns = null, top = 200 }) => {
    if (!LISTS[list] || list === 'responses') throw new Error(`Unsupported list: ${list}`);
    return { list, where, columns, top, none: Object.values(where).some((values) => [values].flat().length === 0) };
  });
  const sent = wanted.filter((query) => !query.none);
  const guard = currentAccessGuard(); // (Phase 4: a scoped role may name only the places it holds, and the guard learns whose they are)
  for (const { list, where } of sent) guard?.read?.(list, where);
  let answers;
  if (!sharePoint) {
    answers = await Promise.all(sent.map(({ list, where }) => request('GET', `/${list}${localFilter(where)}`)));
  } else {
    // (`columns` and `top`, Prompt 26: an index read, lib/admin/list-index.js. Named or not, it is one read of one page; the rest of the list follows by its link.)
    const addresses = sent.map(({ list, where, columns, top }) => spItemsAddress(list, where, top, columns));
    const together = await spReadTogether(addresses);
    answers = await Promise.all(sent.map(async ({ list }, position) => {
      const first = together[position];
      let rows;
      if (first) {
        const next = nextOf(first);
        rows = [...rowsIn(first), ...(next ? await spPages(next) : [])];
      } else {
        rows = await spPages(addresses[position]).catch(list === 'appsettings' ? notMade : (error) => { throw error; });
      }
      return rows.map((row) => spDecode(list, row).item);
    })).catch(sent.some(({ list }) => list === 'appsettings') ? versionFirst : (error) => { throw error; });
    // (Phase 20: a read refused for a column an older site lacks says the version's stop first, as before the column existed.)
    // The lists' version comes with the AppSettings item: a read of it checks it (above).
    sent.forEach(({ list }, at) => { if (list === 'appsettings') versioned(answers[at].find((row) => row.id === 'default') ?? null); });
  }
  sent.forEach(({ list }, at) => guard?.learn?.(list, answers[at]));
  let position = 0;
  return wanted.map((query) => (query.none ? [] : answers[position++]));
}
