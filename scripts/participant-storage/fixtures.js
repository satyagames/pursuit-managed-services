// The participant storage suite's harness (Prompt 51, Phase F: moved unchanged out of scripts/test-participant-storage.js, which runs every
// part in one process): the mocked site, a page of its own, the local server on a scratch copy of server/data (started before the first
// test and stopped after the last), and the small helpers the parts share. Not a suite of its own: scripts/test-participant-storage.js
// imports it first.
import { freePort } from '../free-port.js';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { createAnswerStore } from '../../migration/src/lib/participant/answer-store.js';
import { createActivityContent } from '../../migration/src/lib/participant/activity-content.js';
import { bootParticipant } from '../../migration/src/lib/participant/boot.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { createSharePointFake } from '../sharepoint-fake.js';

export const ROOT = path.join(import.meta.dirname, '..', '..');
export const realFetch = globalThis.fetch;
export const DAY = '2026-10-11';
export const measured = []; // [what, requests, budget] rows, printed at the end
/**
 * (Prompt 52, Phase 3, the owner's decision 3) Go live gives the day's session its own copy of the client's activities, under ids made from the
 * session's: `mine('q-trivia-1')` is Kroger's first trivia question as the session of DAY holds it (another client's with `slug`).
 */
export const mine = (id, slug = 'kroger') => `${id}~${slug}-${DAY}`;

// ---- Harness -------------------------------------------------------------------------------------

/** A fake SharePoint with both sample clients seeded and `clientId` live. Requests so far are forgotten. */
export async function liveSharePoint(clientId = 'c-kroger', options = {}) {
  const fake = createSharePointFake(options);
  fake.install();
  ds.configure({ sharePoint: fake.settings });
  await seedPack(ds, samplePack());
  const { session } = await ds.activateClient(clientId, DAY);
  fake.reset();
  return { fake, session };
}

export const memoryStorage = () => {
  const map = new Map();
  return { map, getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); } };
};

/** A store whose waits are recorded instead of slept, so a failing save does not slow the suite. */
export function testStore({ storage = memoryStorage(), api = ds } = {}) {
  const sleeps = [];
  const store = createAnswerStore({ api, storage, sleep: async (ms) => { sleeps.push(ms); } });
  return { store, storage, sleeps };
}

/**
 * The boot as the page runs it (App.svelte): with the page's holder of the activities' questions (Phase 10j, lib/participant/activity-content.js), which a
 * QR scan has read them beside the claim. Resolves to the boot's result, with that holder as `held`.
 */
export async function pageBoot(api, request) {
  const held = createActivityContent({ api });
  return Object.assign(await bootParticipant(api, { ...request, content: held }), { held });
}

/** A visit begun at Welcome ("Click here to begin"): the page makes the id. `options` may name the signed-in account. */
export const newVisit = (sessionId, clientId = 'c-kroger', options = undefined) => ds.beginVisit(crypto.randomUUID(), sessionId, clientId, options);
/** A session's guests or its visit log, read the way the admin reads them. */
export const listOf = async (list, sessionId) => (await ds.readLists([{ list, where: { sessionId } }]))[0];

export const visitOf = (track, restartedAt = null) => ({ trackId: track.id ?? track, sessionId: track.sessionId, clientId: track.clientId ?? null, restartedAt });
export const answer = (questionId, value, extra = {}) => ({ questionId, answer: value, firstAnswer: value, attempts: 1, correct: null, ...extra });
export const writes = (fake) => fake.select((entry) => entry.list === 'responses' && entry.method !== 'GET');
export const shape = (entry) => `${entry.method} ${entry.list ?? entry.path.split('/_api')[1]}`;
export const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });
export const sorted = (list) => [...list].sort();

/** `count` visitors with a personal QR code each, the session being in client-visit mode: how the Kroger team arrives. */
export async function visitorCodes(session, count, clientId = 'c-kroger') {
  await ds.setSessionParticipationMode(session.id, 'client-visit');
  const tokens = [];
  for (let index = 0; index < count; index += 1) {
    const visitor = await ds.createVisitor({ sessionId: session.id, displayName: `Guest ${index + 1}`, enabled: true });
    tokens.push(await ds.provisionQrToken(clientId, session.id, { visitorId: visitor.id }));
  }
  return tokens;
}

/**
 * A page of its own: the data service loaded as a separate module, so that it shares no write
 * token, no list metadata and no unfinished scan with any other "device" in the same test.
 */
export let pagesOpened = 0;
export async function freshPage(settings) {
  const page = await import(`../../migration/src/lib/data/dataService.js?page=${pagesOpened += 1}`);
  page.configure(settings);
  return page;
}

export let server;
export let dataDir;
export let localBase;

before(async () => {
  dataDir = await mkdtemp(path.join(os.tmpdir(), 'cec-storage-'));
  await cp(path.join(ROOT, 'server', 'data'), dataDir, { recursive: true });
  // (Prompt 72: these suites go live with a session a test, all on one day, in one folder: the limit of live sessions is set to its most here.
  // The limit itself is scripts/test-go-live.js's.)
  await writeFile(path.join(dataDir, 'appsettings.json'), JSON.stringify([{ id: 'default', maxLiveSessions: 30 }]));
  const port = await freePort();
  server = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve, reject) => {
    server.once('exit', (code) => reject(new Error(`server exited early (code ${code})`)));
    server.stdout.on('data', (chunk) => String(chunk).includes('running') && resolve());
  });
  localBase = `http://localhost:${port}/api`;
});

after(async () => {
  server?.kill();
  globalThis.fetch = realFetch;
  ds.configure({ baseUrl: '/api' });
  await rm(dataDir, { recursive: true, force: true });
  if (measured.length) {
    console.log('\nMeasured against the mocked SharePoint REST:');
    for (const [what, count, budget] of measured) console.log(`  ${String(count).padStart(4)}  ${budget ? `(budget ${budget})`.padEnd(14) : ''.padEnd(14)} ${what}`);
    // Phase 10b: these are the requests the data layer sends. A page on SharePoint asks for one thing more, before any of them and on
    // every load: its settings file, pms-config.txt, a small static file in its own folder (lib/settings/settings-file.js), which is not a
    // REST request. So a first screen is 8 list requests plus 1 file, and the first device of a session on a QR scan 9 plus 1.
    // scripts/migration-tests/sharepoint.spec.ts counts the file in a browser; on the local server none is asked for.
    console.log('        + 1 request for pms-config.txt before each "boot" above, in a page on SharePoint (none on the local server)');
  }
});

export function useLocal() {
  globalThis.fetch = realFetch;
  ds.configure({ baseUrl: localBase });
}

