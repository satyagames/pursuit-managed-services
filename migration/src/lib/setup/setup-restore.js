// Setup's Restore of a version 2 backup (Prompt 73): what a backup of one site holds, put on another site, so that the new site equals the old.
// Plain JS with JSDoc and no DOM; ONLY the Setup page imports it (`npm run test:bundle`). A version 1 file is not restored here: it is still
// imported by lib/setup/setup-import.js, as before (decision D5).
//
// What binds it (the owner's decisions): it NEVER overwrites a record that is there and never deletes (D3); it can be pressed again at any point
// and carries on (a record whose id is on the site is skipped; a duplicate is a skip); it never makes a session live (D4: a session's live state
// is not in a file, and is taken off any record before it is written); it holds and writes no secret (D2); the pictures' files are not in a file,
// and it says which are missing here (D7).
//
// Four steps, each a function:
//   openBackup      reads the chosen files (one, or the parts of one backup), checks they belong together and are all there, and keeps of each
//                   record only what a plan needs (its id, what it points at, any column this build does not know). One part at a time is held
//                   parsed, so a backup of many parts does not have to fit in memory at once.
//   planRestore     writes nothing: reads the ids on the site, list by list, and says for each list how many records the file holds, how many
//                   are here already, how many will be created, and how many are skipped and why (an orphan; a column this build does not know;
//                   an id that is twice in the file). It names the pictures the file names that this site's library lacks, and the columns the
//                   old site lacked.
//   runRestore      creates what the plan says, in RESTORE_ORDER, 50 records to a request (a $batch of change sets, lib/data/bulk.js
//                   createItemsBatch), one request at a time, with a pause between them. A busy site (429, 503, 504) is waited for and tried
//                   again. A request that is not answered in time is CHECKED, not assumed: the ids of that batch are read, what landed counts
//                   as made, and only the rest is sent again. Then the settings, then one audit line.
//   compareRestore  reads the site again, whole, and compares every record of the file with the record here: missing, different, the same.
//
// The order (RESTORE_ORDER, which is the file's): a record is written after what it belongs to. clients; brandtemplates; sections (a client's
// activities; a session's own copies name their session, which comes after them, so that a session never appears before its activities do);
// questions (their activity); options (their question); sessions (their client); users; roleassignments (their person); visitorroster (their
// session); qrtokens (their session and guest); tracks (their session); responses (their session and iPad); uservisitlogs; sessionsummary (their
// session); auditlog; mailoutbox; appsettings last. SharePoint holds no such links itself: the order matters for a restore that is stopped part
// way, and for what counts as an orphan (POINTS_AT in backup.js).
//
// Ids are kept, so every link holds, and nothing the app counts by is renumbered: a session's Sequence is a column of its own row and comes back
// as it was; a planned session's id is made from its client, day and time and tried again with -2, -3 against the ids that are THERE
// (lib/data/planning.js), so restored ids are simply taken; PMSAppSettings holds no counter (its settings are filled in only where this site has
// none). scripts/test-setup-restore.js holds a restored session to its Sequence.
//
// A picture's address is stored whole (https://<site>/<library>/<file>), so a record of the old site names the old site's library. Restore
// writes each such address as this site's library's (the same file name), so that copying the pictures across is all that is left to do; Compare
// does the same before it compares, and (Prompt 77) takes a picture's address in either library, however it is spelt, as its file. People: PMSUsers and PMSRoleAssignments come back as they were (status, scope, expiry: an expired role is
// restored expired). Restore never touches SharePoint's own groups: the words after it lead to the Site groups card.
import { LIVE_FIELDS, counted } from './backup.js';
import { LISTS } from '../schema/pms-schema.js';
import { comparable, planRestore, plural, restoredRecord, withPicturesAtHome } from './restore-plan.js';

export { AFTER_RESTORE, MAX_FILE_WORDS, RESTORE_ORDER, openBackup, planRestore, restoredRecord } from './restore-plan.js';

/** The audit list's word for Restore's line: `content` (content copied from elsewhere, Prompt 58). The line's Detail begins "Restored from backup of".
 * No new word: the audit list's words are carried by every page, and this prompt leaves the participant page as it was. */
const AUDIT_ACTION = 'content';
const BUSY = [429, 503, 504];
const pause = (/** @type {number} */ ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * Restores. It plans again first (so it is safe to press at any point: what is here is skipped), then creates what is missing, list by list in
 * RESTORE_ORDER. Never throws for a refusal: resolves to
 *   { state: 'done' | 'stopped' | 'failed', rows: [{ list, title, created, there, skipped, failed }], created, checked, requests, words, plan }
 * (`checked`: how many batches were cut off and looked up; `words`: what happened and what to press next).
 * @param {Awaited<ReturnType<typeof openBackup>>} source @param {{ data: any, staff: any, siteUrl?: string | null }} site
 * @param {{ signal?: AbortSignal | null, onProgress?: (step: { list: string, title: string, done: number, total: number, lists: number, of: number }) => void, batchSize?: number,
 *   gapMs?: number | null, waitMs?: number, tries?: number, pauseMs?: number | null, actor?: string | null, now?: Date }} [options]
 *   `batchSize`: records to a request (50 at most); `gapMs`: the pause between two requests (150 ms on SharePoint); `waitMs`: how long a batch is
 *   waited for (60 s); `tries`: how often a batch is sent at most (3), each after a wait or a look; `pauseMs`: a test's own wait when the site is busy;
 *   `actor`: who is restoring, for the audit line.
 */
export async function runRestore(source, site, { signal = null, onProgress = () => {}, batchSize = 50, gapMs = null, waitMs = 60_000, tries = 3, pauseMs = null, actor = null, now = new Date() } = {}) {
  const { data, staff } = site;
  const gap = gapMs ?? (data.isSharePointMode() ? 150 : 0);
  const size = Math.max(1, Math.min(50, batchSize));
  let plan;
  try { plan = await planRestore(source, site); } catch (cause) {
    return { state: /** @type {const} */ ('failed'), rows: [], created: 0, checked: 0, requests: 0, plan: null, words: `Nothing was restored: the site could not be read: ${/** @type {Error} */ (cause).message}` };
  }
  if (!plan.ok) return { state: /** @type {const} */ ('failed'), rows: [], created: 0, checked: 0, requests: 0, plan, words: `Nothing was restored. ${plan.words}` };
  const done = [];
  let created = 0;
  let checked = 0;
  let requests = 0;
  const finish = (/** @type {'done' | 'stopped' | 'failed'} */ state, /** @type {string} */ words) => ({ state, rows: done, created, checked, requests, plan, words });
  const summary = () => (created ? `${plural(created, 'record')} created (${done.filter((row) => row.created).map((row) => counted(row.list, row.created)).join(', ')})` : 'Nothing was created: everything the file holds that can be restored is here already');

  /** One batch, to its end: sent, waited for when the site is busy, looked up when it was cut off, and sent again only for what is not there. */
  const createBatch = async (/** @type {string} */ list, /** @type {Record<string, any>[]} */ records) => {
    let pending = records;
    let single = false;
    let made = 0;
    let there = 0;
    for (let attempt = 0; pending.length; attempt += 1) {
      if (attempt >= tries) throw new Error(`${plural(pending.length, 'record')} of ${plan.rows.find((row) => row.list === list)?.title} could not be created in ${tries} tries (the first: ${pending[0].id}).`);
      let outcomes;
      try {
        requests += 1;
        outcomes = await staff.createItemsBatch(list, pending, { wait: waitMs, single });
      } catch (cause) {
        const error = /** @type {{ status?: number, retryAfter?: number, message: string }} */ (cause);
        if (BUSY.includes(/** @type {number} */ (error.status))) { await pause(pauseMs ?? Math.min(error.retryAfter ?? 2000 * 2 ** attempt, 5 * 60_000)); continue; }
        if (error.status === undefined) {
          // No answer in time (or no connection): what the request made is not known. Look, never assume.
          checked += 1;
          const landed = await staff.readItemIds(list, pending.map((record) => String(record.id)));
          made += landed.size;
          pending = pending.filter((record) => !landed.has(String(record.id)));
          continue;
        }
        if ([400, 404, 405, 501].includes(error.status) && !single) { single = true; attempt -= 1; continue; } // (a site that cannot batch refused the envelope whole: one by one from here)
        throw cause;
      }
      const unknown = [];
      const refused = [];
      outcomes.forEach((/** @type {{ status: string, message?: string }} */ outcome, /** @type {number} */ at) => {
        if (outcome.status === 'created') made += 1;
        else if (outcome.status === 'exists') there += 1;
        else if (outcome.status === 'unknown') unknown.push(pending[at]);
        else refused.push({ record: pending[at], message: outcome.message });
      });
      if (refused.length) throw new Error(`${refused[0].record.id} was refused: ${String(refused[0].message).replace(/^SharePoint \(\d+\):\s*/, '')}`);
      if (unknown.length) {
        checked += 1;
        const landed = await staff.readItemIds(list, unknown.map((record) => String(record.id)));
        made += landed.size;
        pending = unknown.filter((record) => !landed.has(String(record.id)));
        single = true;
      } else pending = [];
    }
    return { made, there };
  };

  const lists = plan.rows.filter((row) => row.list !== 'appsettings');
  for (const [at, row] of lists.entries()) {
    const result = { list: row.list, title: row.title, created: 0, there: row.here, skipped: row.skipped.reduce((count, each) => count + each.count, 0), failed: 0 };
    done.push(result);
    const step = (/** @type {number} */ count) => onProgress({ list: row.list, title: row.title, done: count, total: row.create, lists: at, of: lists.length });
    step(0);
    if (!row.create) continue;
    const left = new Set(row.createIds);
    const partsOf = [...new Set(source.index[row.list].filter((entry) => left.has(entry.id)).map((entry) => entry.part))].sort((a, b) => a - b);
    try {
      for (const n of partsOf) {
        const records = ((await source.load(n)).data[row.list] ?? []).filter((/** @type {{ id: unknown }} */ record) => left.delete(String(record.id)))
          .map((/** @type {Record<string, any>} */ record) => restoredRecord(row.list, record, plan.move));
        for (let from = 0; from < records.length; from += size) {
          if (signal?.aborted) return finish('stopped', `Stopped. ${summary()}. Press Restore again to carry on: what is here is skipped.`);
          const { made, there } = await createBatch(row.list, records.slice(from, from + size));
          result.created += made;
          result.there += there;
          created += made;
          step(result.created + there);
          if (gap && (from + size < records.length || n !== partsOf.at(-1))) await pause(gap);
        }
      }
    } catch (cause) {
      result.failed = row.create - result.created;
      return finish('failed', `Restore stopped at ${row.title}: ${/** @type {Error} */ (cause).message} ${summary()}. What was created stays; press Restore again to carry on.`);
    }
    step(row.create);
    if (signal?.aborted && at < lists.length - 1) return finish('stopped', `Stopped. ${summary()}. Press Restore again to carry on: what is here is skipped.`);
    if (gap) await pause(gap);
  }

  // The settings, where this site has none of its own.
  const settings = plan.rows.find((row) => row.list === 'appsettings');
  if (settings) {
    const result = { list: 'appsettings', title: settings.title, created: 0, there: settings.here, skipped: settings.skipped.reduce((/** @type {number} */ count, /** @type {{ count: number }} */ each) => count + each.count, 0), failed: 0 };
    done.push(result);
    if (settings.settings.fill.length) {
      try {
        requests += 1;
        await data.updateAppSettings(settings.settings.values);
        result.created = settings.settings.fill.length;
        created += result.created;
      } catch (cause) {
        return finish('failed', `Restore stopped at the settings: ${/** @type {Error} */ (cause).message} ${summary()}. Press Restore again to carry on.`);
      }
    }
  }

  // One audit line, when anything was created: where the backup came from, who restored it, and how much.
  let auditWords = '';
  if (created) {
    const counts = done.filter((row) => row.created && row.list !== 'appsettings').map((row) => counted(row.list, row.created)).join(', ');
    const detail = `Restored from backup of ${source.meta.takenAt.slice(0, 16).replace('T', ' ')} UTC taken at ${source.meta.site ?? 'the local server'}: ${plural(created, 'record')} (${counts})`;
    try {
      requests += 1;
      await data.addAccessRecord('auditlog', { id: `audit-${crypto.randomUUID()}`, actor: actor ?? 'unknown', action: AUDIT_ACTION, targetUser: '', role: '', clientId: '', sessionId: '', detail: detail.slice(0, 255), occurredAt: now.toISOString() });
    } catch (cause) {
      auditWords = ` The audit line could not be written: ${/** @type {Error} */ (cause).message}`;
    }
  }
  const skippedAll = plan.totals.skipped ? ` ${plural(plan.totals.skipped, 'record')} of the file ${plan.totals.skipped === 1 ? 'was' : 'were'} left out, as Check the file said.` : '';
  return finish('done', `Restore complete: ${summary()}.${skippedAll}${auditWords} No session was made live, no admin was added and no SharePoint group was changed. Now press Compare; then add the people to the site groups (Site groups), and press Check site access in People.`);
}

const hashOf = (/** @type {string} */ text) => {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  for (let at = 0; at < text.length; at += 1) { const code = text.charCodeAt(at); a = Math.imul(a ^ code, 0x01000193); b = Math.imul(b + code, 0x85ebca6b) ^ (b >>> 13); }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${text.length.toString(36)}`;
};

/**
 * Compare: reads the site again, every list of the file whole, and compares each record of the file (as Restore writes it) with the record of
 * the same id here. Reads only. Resolves to
 *   { same, rows: [{ list, title, inFile, onSite, missing, different, leftOut, pictures, same, words }], words }
 * `pictures` (Prompt 77): the same but for a picture's address, which is this site's library's here and the old site's in the file: not a difference.
 * `missing`: in the file, to be restored, and not here. `different`: here, and not as the file has it (a record that was here before: Restore
 * never overwrites). `leftOut`: what Check the file said it skips (an orphan, an unknown column, an id twice): not a difference. `onSite`: how
 * many records the list holds here in all.
 * @param {Awaited<ReturnType<typeof openBackup>>} source @param {{ data: any, staff: any, siteUrl?: string | null }} site
 * @param {{ onProgress?: (step: { list: string, title: string, lists: number, of: number }) => void, signal?: AbortSignal | null }} [options]
 */
export async function compareRestore(source, site, { onProgress = () => {}, signal = null } = {}) {
  if (!source.ok || source.version !== 2) throw new Error('compareRestore takes a version 2 backup that openBackup has opened.');
  const plan = await planRestore(source, site);
  const rows = [];
  const lists = plan.rows;
  for (const [at, planned] of lists.entries()) {
    const { list } = planned;
    onProgress({ list, title: planned.title, lists: at, of: lists.length });
    const leftOut = planned.skipped.reduce((/** @type {number} */ count, /** @type {{ reason: string, count: number }} */ each) => count + (['orphan', 'unsupported column', 'id clash'].includes(each.reason) ? each.count : 0), 0);
    if (list === 'appsettings') {
      const kept = planned.settings.kept.length;
      const unfilled = planned.settings.fill.length;
      rows.push({ list, title: planned.title, inFile: planned.inFile, onSite: planned.here, missing: unfilled, different: kept, leftOut: 0, same: unfilled === 0 && kept === 0,
        words: unfilled ? `${plural(unfilled, 'setting')} of the file ${unfilled === 1 ? 'is' : 'are'} not set here yet: ${planned.settings.columns(planned.settings.fill).join(', ')}.` : kept ? `${plural(kept, 'setting')} here ${kept === 1 ? 'differs' : 'differ'} from the file (this site's own value is kept): ${planned.settings.columns(planned.settings.kept).join(', ')}.` : 'The same.' });
      continue;
    }
    if (planned.problem) { rows.push({ list, title: planned.title, inFile: planned.inFile, onSite: 0, missing: planned.inFile, different: 0, leftOut, same: false, words: planned.problem }); continue; }
    /** @type {Map<string, string>} */
    const onSite = new Map();
    // (Prompt 77) A record whose pictures' addresses stand in one of the two libraries, by its file names alone. An answer names no picture.
    /** @type {Map<string, string>} */
    const atHome = new Map();
    const homed = (/** @type {Record<string, any>} */ record) => hashOf(withPicturesAtHome(list, record, plan.homes));
    await site.staff.readListPages(list, { signal, top: ['responses', 'sessionsummary', 'mailoutbox', 'clients', 'brandtemplates'].includes(list) ? 200 : 1000,
      columns: list === 'responses' ? null : Object.keys(LISTS[list].fields).filter((key) => !(list === 'sessions' && LIVE_FIELDS.includes(key))),
      onPage: (/** @type {Record<string, any>[]} */ records) => { for (const record of records) { onSite.set(String(record.id), hashOf(comparable(list, record))); if (list !== 'responses') atHome.set(String(record.id), homed(record)); } } });
    let missing = 0;
    let different = 0;
    let pictures = 0;
    const seen = new Set();
    for (const n of [...new Set(source.index[list].map((entry) => entry.part))].sort((a, b) => a - b)) {
      for (const record of (await source.load(n)).data[list] ?? []) {
        const id = String(record?.id ?? '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        const mine = onSite.get(id);
        if (mine === undefined) missing += 1;
        else if (mine === hashOf(comparable(list, record))) continue;
        else if (list !== 'responses' && atHome.get(id) === homed(record)) pictures += 1;
        else if (mine !== hashOf(comparable(list, restoredRecord(list, record, plan.move)))) different += 1;
      }
    }
    const lacking = Math.max(0, missing - leftOut);
    rows.push({ list, title: planned.title, inFile: planned.inFile, onSite: onSite.size, missing: lacking, different, leftOut, pictures, same: lacking === 0 && different === 0,
      words: [lacking ? `${counted(list, lacking)} of the file ${lacking === 1 ? 'is' : 'are'} not here` : '', different ? `${counted(list, different)} here ${different === 1 ? 'differs' : 'differ'} from the file (already here before: Restore never overwrites)` : '',
        leftOut ? `${counted(list, leftOut)} left out on purpose (${planned.skipped.map((/** @type {{ reason: string }} */ each) => each.reason).join(', ')})` : ''].filter(Boolean).join('; ') || 'The same.' });
  }
  const differing = rows.filter((row) => !row.same);
  const orphans = rows.reduce((count, row) => count + row.leftOut, 0);
  return {
    same: differing.length === 0, rows,
    words: differing.length
      ? `The site differs from the file in ${plural(differing.length, 'list')}: ${differing.map((row) => `${row.title} (${row.words.replace(/\.$/, '')})`).join('; ')}.`
      : `No difference: every record of the file that Restore puts back is on this site, the same.${orphans ? ` ${plural(orphans, 'record')} of the file ${orphans === 1 ? 'was' : 'were'} left out on purpose (an orphan, an unknown column or an id twice).` : ''}`,
  };
}
