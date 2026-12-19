// Section 18 (Prompt 73): Setup's whole-list reads and creates in bulk, for Backup and Restore (lib/setup/backup-tools.js, lib/setup/setup-restore.js).
//   readListPages     every record of a list, a page at a time, naming only the columns asked for (a site one version older is read with the
//                     columns it has); it checks no version and decodes an answer item that cannot be read as its text, so a backup holds it
//   readItemIds       the AppIds of a list (all of them, two columns a row), or which of some ids are there
//   createItemsBatch  up to 50 records created in ONE request, a $batch whose parts are change sets of one create each, so each record is
//                     answered by itself (made, there already, or refused); one by one where the site cannot batch. It never updates and never deletes
//   sendPatiently     one request of Setup's with a longer wait than the pages' 20 s (Create a list, Add a column)
// The requests themselves are core.js's spHttp (the one fetch, the write token, its retries); `wait` and `raw` are the two options it takes for
// these calls only. No state here.
//
// Passed on by the staff pages' door, staffService.js, not by dataService.js: the participant page carries none of it.
import { ID, LISTS, selectOf } from '../schema/pms-schema.js';
import { READ_CHUNK, RESPONSE, chunked, nextOf, pause, rowsIn, spEncode, spLiteral } from './encoding.js';
import { fits, request, sharePoint, spDecode, spHttp, spListPath, spMetadata, spSite } from './core.js';

/** How long one of Setup's long requests waits for its answer. */
const LONG_WAIT = 60_000;
/** The most records one batch creates. */
const BATCH_MOST = 50;
const JSON_PLAIN = 'application/json;odata=nometadata';
/** The local server keeps the answers in participantresponses (server/api.js). */
const localName = (list) => (list === 'responses' ? 'participantresponses' : list);
const known = (list) => { if (!LISTS[list]) throw new Error(`Unknown list: ${list}`); return list; };

/**
 * One read of a long run of reads, waited for when the site is busy: core.js has already tried a 429, 503 or 504 four times within seconds; this
 * waits as long as the site asked (Retry-After, five minutes at most), or 2, 4 and 8 s, and tries three times more before it gives up.
 */
async function readWaiting(resource, pauseMs = null) {
  for (let attempt = 0; ; attempt += 1) {
    try { return (await spHttp('GET', resource)).data; } catch (error) {
      if (![429, 503, 504].includes(error.status) || attempt === 3) throw error;
      await pause(pauseMs ?? Math.min(error.retryAfter ?? 2000 * 2 ** attempt, 5 * 60_000));
    }
  }
}

/** One row as a record. An answer item keeps its own id and, when its saved answers cannot be read as a list, their text (`damaged`). */
function recordOf(list, row, unreadable) {
  if (list === 'responses') {
    const text = row[RESPONSE.responses];
    let responses = [];
    try { responses = text === undefined || text === null || text === '' ? [] : JSON.parse(text); } catch { responses = null; }
    const record = { id: String(row[ID]), trackId: row[RESPONSE.trackId] ?? null, sessionId: row[RESPONSE.sessionId] ?? null, clientId: row[RESPONSE.clientId] ?? null };
    return Array.isArray(responses) ? { ...record, responses } : { ...record, damaged: String(text) };
  }
  try { return spDecode(list, row).item; } catch (error) {
    unreadable.push({ id: row[ID] ?? null, reason: String(error.message) });
    return null;
  }
}

/**
 * Every record of `list`, a page at a time: `onPage(records)` is awaited for each page, in the list's own order. `columns` are the field keys to
 * name (all of the list's by default): a column the site lacks must not be named, and its field is then left off the records. `top` is the page's
 * size. Reads only; checks no version (a backup must work on a site one version older). Resolves to { count, requests, unreadable }, `unreadable`
 * the records of a list other than the answers that could not be decoded ([{ id, reason }]): they are left out and named.
 * A busy site (429, 503, 504) is waited for (`pauseMs`: a test's own wait).
 * @param {string} list @param {{ columns?: string[] | null, top?: number, onPage: (records: any[]) => unknown, signal?: AbortSignal | null, pauseMs?: number | null }} options
 */
export async function readListPages(list, { columns = null, top = 200, onPage, signal = null, pauseMs = null }) {
  known(list);
  const unreadable = [];
  if (!sharePoint) {
    const records = (await request('GET', `/${localName(list)}`)).map((item) => (list === 'responses' ? { id: String(item.id ?? item.trackId), ...item } : item));
    await onPage(records);
    return { count: records.length, requests: 1, unreadable };
  }
  const fields = (columns ?? Object.keys(LISTS[list].fields)).filter((key) => LISTS[list].fields[key]);
  let resource = `${spListPath(list)}/items?$top=${top}&${selectOf(list, fields)}`;
  let count = 0;
  let requests = 0;
  while (resource) {
    if (signal?.aborted) throw Object.assign(new Error('Stopped.'), { name: 'AbortError', code: 'stopped' });
    const data = await readWaiting(resource, pauseMs);
    requests += 1;
    const records = rowsIn(data).map((row) => recordOf(list, row, unreadable)).filter(Boolean);
    count += records.length;
    await onPage(records);
    resource = nextOf(data);
  }
  return { count, requests, unreadable };
}

/**
 * The AppIds of `list` as a Set: all of them (a page of 5,000 two-column rows at a time), or, given `ids`, those of them that are on the site
 * (20 ids a read, by the indexed AppId). Reads only.
 * @param {string} list @param {string[] | null} [ids]
 */
export async function readItemIds(list, ids = null) {
  known(list);
  const found = new Set();
  if (!sharePoint) {
    for (const item of await request('GET', `/${localName(list)}`)) found.add(String(item.id ?? item.trackId));
    return ids ? new Set(ids.filter((id) => found.has(String(id)))) : found;
  }
  const read = async (first) => {
    for (let resource = first; resource;) {
      const data = await readWaiting(resource);
      for (const row of rowsIn(data)) found.add(String(row[ID]));
      resource = nextOf(data);
    }
  };
  if (!ids) await read(`${spListPath(list)}/items?$select=Id,${ID}&$top=5000`);
  else for (const some of chunked([...new Set(ids.map(String))], READ_CHUNK)) await read(`${spListPath(list)}/items?$filter=(${some.map((id) => `${ID} eq ${spLiteral(id)}`).join(' or ')})&$select=Id,${ID}&$top=${READ_CHUNK * 2}`);
  return found;
}

/** What a create sends for a record: its columns, its AppId and SharePoint's own Title (a copy of its title, name or id, as every create of the app writes). */
function bodyOf(list, record) {
  const id = String(record.id);
  if (list === 'responses') {
    const fields = spEncode(list, { sessionId: record.sessionId ?? undefined, trackId: record.trackId ?? undefined, clientId: record.clientId ?? undefined, responses: record.damaged === undefined ? record.responses ?? [] : [] });
    if (record.damaged !== undefined) fields[RESPONSE.responses] = record.damaged; // (as it was stored: the new site names the same damaged item)
    return { Title: id, ...fields, [ID]: id };
  }
  return { Title: record.title ?? record.name ?? id, ...spEncode(list, fits(list, record)), [ID]: id };
}

/** What one answer of a batch means for its record. A value AppId holds already is `exists`, however SharePoint says it (core.js's rule). */
function outcomeOf(status, text) {
  if (status >= 200 && status < 300) return { status: 'created' };
  let said = {};
  try { const parsed = JSON.parse(text); said = parsed?.error ?? parsed?.['odata.error'] ?? {}; } catch { /* not JSON: the status is all there is */ }
  const message = typeof said.message === 'string' ? said.message : said.message?.value ?? '';
  if ([400, 409, 500].includes(status) && (/SPDuplicateValuesFoundException/.test(said.code ?? '') || /duplicate|unique value/i.test(message))) return { status: 'exists' };
  return { status: 'failed', message: `SharePoint (${status}): ${message || 'no reason given'}`, code: status };
}

/** The answers of a $batch of change sets, in order: each part's own status line and what follows it. */
function batchAnswers(text) {
  const mark = /^--([^\r\n]+)/m.exec(text)?.[1];
  if (!mark) return [];
  return text.split(`--${mark}`).slice(1, -1).map((part) => {
    const lines = part.split(/\r?\n/);
    const at = lines.findIndex((line) => /^HTTP\/[\d.]+ \d{3}/.test(line));
    if (at === -1) return null;
    const blank = lines.indexOf('', at);
    return outcomeOf(Number(/ (\d{3})/.exec(lines[at])[1]), blank === -1 ? '' : lines.slice(blank + 1).filter((line) => !line.startsWith('--')).join('\n'));
  });
}

/**
 * Creates `records` (50 at most) in `list`, each under its own id, and resolves to one outcome a record, in order:
 *   { id, status: 'created' | 'exists' | 'failed' | 'unknown', message? }
 * `exists`: a record of that id is there already, and was not touched. `failed`: this record was refused (its message says why); the others are
 * not affected. `unknown`: the request was answered in a way that does not say (the caller reads the ids before it sends anything again).
 * On SharePoint it is ONE request, a $batch in which each create is a change set of its own; with `batch: false` in the settings, or `single`,
 * one request a record. A request that is not answered within `wait` throws (TimeoutError): what it made is not known, and the caller must look.
 * It never changes a record that exists and never deletes.
 * @param {string} list @param {Record<string, any>[]} records @param {{ wait?: number, single?: boolean }} [options]
 */
export async function createItemsBatch(list, records, { wait = LONG_WAIT, single = false } = {}) {
  known(list);
  if (records.length > BATCH_MOST) throw new Error(`A batch creates ${BATCH_MOST} records at most; this is ${records.length}.`);
  const made = records.map((record) => {
    try {
      if (record?.id === undefined || record.id === null || record.id === '') throw new Error('A record needs its id.');
      return { id: String(record.id), body: sharePoint ? bodyOf(list, record) : record };
    } catch (error) { return { id: String(record?.id ?? ''), status: 'failed', message: String(error.message) }; }
  });
  const sendable = made.filter((entry) => entry.body);
  const one = async (entry) => {
    try {
      if (sharePoint) await spHttp('POST', `${spListPath(list)}/items`, { body: entry.body, idempotent: true, wait });
      else await request('POST', `/${localName(list)}`, entry.body);
      entry.status = 'created';
    } catch (error) {
      if (error.status === undefined) throw error; // (no answer: a timeout or no connection; the caller looks before it sends again)
      Object.assign(entry, error.status === 409 ? { status: 'exists' } : { status: 'failed', message: String(error.message), code: error.status });
    }
  };
  if (sendable.length) {
    if (sharePoint) await spMetadata(list); // (the list's columns are this build's: a restore onto lists that are not ready is refused before it writes)
    if (!sharePoint || single || sharePoint.batch === false || sendable.length === 1) {
      for (const entry of sendable) await one(entry);
    } else {
      const root = `${spSite()}/_api`;
      const boundary = `batch_${crypto.randomUUID()}`;
      const address = new URL(`${root}${spListPath(list)}/items`).href;
      const body = [
        ...sendable.flatMap((entry) => {
          const set = `changeset_${crypto.randomUUID()}`;
          return [`--${boundary}`, `Content-Type: multipart/mixed; boundary=${set}`, '', `--${set}`, 'Content-Type: application/http', 'Content-Transfer-Encoding: binary', '',
            `POST ${address} HTTP/1.1`, `Content-Type: ${JSON_PLAIN}`, `Accept: ${JSON_PLAIN}`, '', JSON.stringify(entry.body), '', `--${set}--`];
        }),
        `--${boundary}--`, '',
      ].join('\r\n');
      const type = `multipart/mixed; boundary=${boundary}`;
      const { data } = await spHttp('POST', '/$batch', { body: new Blob([body], { type }), headers: { 'Content-Type': type }, idempotent: true, wait, raw: true });
      const answers = typeof data === 'string' ? batchAnswers(data) : [];
      const whole = answers.length === sendable.length;
      sendable.forEach((entry, at) => Object.assign(entry, whole && answers[at] ? answers[at] : { status: 'unknown', message: 'The batch was answered, but not record by record.' }));
    }
  }
  return made.map(({ id, status, message, code }) => ({ id, status, ...(message ? { message } : {}), ...(code ? { code } : {}) }));
}

/**
 * One request of the Setup page to the site's REST API that may take long (Create a list, Add a column): as sendToSharePoint, with a wait of
 * 60 s where every page's request waits 20. Unanswered in that time it throws (TimeoutError), and the caller reads whether it worked before it
 * sends it again (lib/setup/provision.js). SharePoint only.
 */
export async function sendPatiently(method, resource, body, headers, wait = LONG_WAIT) {
  if (!sharePoint) throw new Error('SharePoint mode is not enabled on this page.');
  return (await spHttp(method, resource, { body, headers, wait })).data;
}
