// The admin Today suite's harness (Prompt 51, Phase F: moved unchanged out of scripts/test-admin-today.js, which runs every part in one
// process): a page of its own, a mocked site seeded with the sample pack, the scene of what uses a client, and the readiness inputs the
// rules are tried on. Not a suite of its own: scripts/test-admin-today.js imports it first.
import path from 'node:path';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { createSharePointFake } from '../sharepoint-fake.js';

/** The check-by-eye lines with the suite's prefix taken off the titles: they name the list as the site has it (see plainTitles). */

export const ROOT = path.join(import.meta.dirname, '..', '..');
export const realFetch = globalThis.fetch;
export const DAY = '2026-10-11';
export const measured = [];
export const shape = (entry) => `${entry.method} ${entry.list ?? entry.path.split('/_api')[1]}${entry.parts ? ` [${entry.parts.map((part) => part.list ?? part.path.split('/_api')[1]).join(', ')}]` : ''}`;

/** A page of its own: the data service as a separate module, so no write token or list metadata is shared between "admins". */
export let pages = 0;
export async function freshPage(settings) {
  const page = await import(`../../migration/src/lib/data/dataService.js?admin-page=${pages += 1}`);
  page.configure(settings);
  return page;
}

export async function site(options = {}) {
  const fake = createSharePointFake(options);
  fake.install();
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  return fake;
}

// ---- Phase 10c-2a, F3: what uses a client, and a session's newest codes, are read by session and never as whole lists ----

export const EARLIER = '2026-10-10';
export const idsOf = (rows) => rows.map((row) => row.id).sort();
/** Kroger: an earlier day with a visit, then today with a visit and two codes. Domino's, live last (beside Kroger since Prompt 72): a visit and a code. Acme: no session. */
export async function usageScene(page) {
  await page.activateClient('c-kroger', EARLIER);
  await page.beginVisit(crypto.randomUUID(), `kroger-${EARLIER}`, 'c-kroger');
  await page.activateClient('c-kroger', DAY);
  await page.beginVisit(crypto.randomUUID(), `kroger-${DAY}`, 'c-kroger');
  await page.provisionQrToken('c-kroger');
  await page.provisionQrToken('c-kroger');
  await page.activateClient('c-dominos', DAY);
  await page.beginVisit(crypto.randomUUID(), `dominos-${DAY}`, 'c-dominos');
  await page.provisionQrToken('c-dominos');
  if (!(await page.getClient('c-acme'))) await page.createClient({ id: 'c-acme', name: 'Acme', slug: 'acme', status: 'active', logoUrl: '', primaryColor: '#045bcc', secondaryColor: '#64748b', createdAt: '2026-10-11T00:00:00.000Z' });
}
/** The same answer worked out the way the screen used to: every session, visit and code there is, picked through here. */
export async function usageFromWholeLists(page, clientId) {
  const [sessions, tracks, tokens] = await Promise.all([page.listSessions(), page.listClientTracks(), page.listQrTokens()]);
  const own = (row) => row.clientId === clientId;
  return { live: sessions.some((session) => own(session) && session.isLive === true), sessions: idsOf(sessions.filter(own)), tracks: idsOf(tracks.filter(own)), tokens: idsOf(tokens.filter(own)) };
}
export const usageIds = (usage) => ({ live: usage.live, sessions: idsOf(usage.sessions), tracks: idsOf(usage.tracks), tokens: idsOf(usage.tokens) });
/** Every address a stretch of the log asked for, a batch's parts included, as list title and query. */
export const addressesOf = (entries) => entries.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => !entry.path.endsWith('/$batch')).map((entry) => `${entry.method} ${entry.list}${entry.query}`);
export const wholeListReads = (addresses) => addresses.filter((address) => /^GET (Tracks|QRTokens)\b/.test(address) && !/SessionId eq /.test(address));

export const client = (extra = {}) => ({ id: 'c-a', name: 'Alpha', slug: 'alpha', status: 'active', logoUrl: '/logo.svg', ...extra });
export const section = (extra = {}) => ({ id: 'sec-1', title: 'History', clientId: 'c-a', enabled: true, questionIds: ['q-1'], ...extra });
export const question = (extra = {}) => ({ id: 'q-1', type: 'single-select', prompt: 'Which year?', ...extra });
export const option = (id, extra = {}) => ({ id, questionId: 'q-1', label: id, correct: null, ...extra });
export const goodInput = (extra = {}) => ({
  client: client(), date: DAY, today: DAY, sections: [section(), section({ id: 'sec-2', title: 'Brands', questionIds: [] })], questions: [question()],
  options: [option('o-1', { correct: true }), option('o-2', { correct: false })], sessions: [], clients: [client()], target: null, roster: null, schema: null, ...extra,
});
export const byId = (rows) => Object.fromEntries(rows.map((row) => [row.id, row]));

