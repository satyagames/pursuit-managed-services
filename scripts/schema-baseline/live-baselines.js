// Prompt 72: the proof that schema version 14's four columns changed what the data layer sends in exactly two ways. Version 14 adds
// PMSClientSessions.IsLive, LiveSince and LiveUntil and PMSAppSettings.MaxLiveSessions, and every item read names its list's columns
// (pms-schema.js selectOf), so each read of a session names three columns more at the end of its `$select`, and each read of the settings item
// one more (a mock's `__next` link of such a read carries them too, encoded). And Setup, on a site it builds or completes, makes the columns and
// the index on IsLive: its own requests (a create, its read-back, the index), in the order Setup makes columns. Nothing else moves. The
// participant page's own build leaves MaxLiveSessions out (vite.config.ts defines __PMS_PARTICIPANT__) but does read a session's three: the
// browsers' start-up baselines are the browser run's to check (request-baseline.spec.ts).
//
// So every node request baseline is translated, as Prompt 65's overrides-baselines.js did for its one column: the suites are run on the last
// commit's tree and on today's, request by request (--order); every request today must be the last commit's, translated, in the same place,
// except requests that make, index or read back a new column, which today may add. A fresh recording must then equal the translation EXACTLY
// (--check). The baselines are never recorded again. A suite whose fresh recording already differed from its baseline at the last commit
// (scripts/test-mail-send.js on main, before this prompt) must differ today in exactly the same entries, translated: it is reported, translated
// like the others, and left for its own fix.
//
//   node scripts/schema-baseline/live-baselines.js --order     every node suite on the last commit's tree and on today's (writes nothing)
//   node scripts/schema-baseline/live-baselines.js --check     the same run, then a fresh recording of every node suite against its translation
//   node scripts/schema-baseline/live-baselines.js --write     ONLY after --check passed: the translation in place, with a line in the header
//                                                             of each file it changes. Refuses a file already translated.
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LISTS, selectOf } from '../../migration/src/lib/schema/pms-schema.js';
import { BASELINE_DIR, NODE_SUITES, differences, exportLastCommit, parse, recordSuite } from '../request-baseline.js';
import { sequence } from './select-baselines.js';

export const LIVE_NOTE = '# Amended in Prompt 72: schema version 14 adds PMSClientSessions.IsLive, LiveSince and LiveUntil and PMSAppSettings.MaxLiveSessions, so each read of a session names three columns more at the end of its `$select` and each read of the settings item one more (encoded too, in a mock\'s `__next` link), and Setup, where it makes the lists, makes the four columns and the index on IsLive. Translated by scripts/schema-baseline/live-baselines.js, which proves nothing else changed; not recorded again.';

/** The list, the columns it gained, and its `$select` before and since. */
const GAINED = [['sessions', ['IsLive', 'LiveSince', 'LiveUntil']], ['appsettings', ['MaxLiveSessions']]].map(([key, columns]) => {
  const now = selectOf(key);
  const tail = `,${columns.join(',')}`;
  if (!now.endsWith(tail)) throw new Error(`${key}: ${columns.join(', ')} are not the last columns of ${now}`);
  return { key, title: LISTS[key].title, columns, before: now.slice(0, -tail.length), now };
});

/** Suites first recorded in Prompt 72 (request-baseline.js RECORDED_LATER). */
const NEW_SUITES = ['test-multi-live'];

/** The suites where Setup makes columns in lanes side by side (test-provision, test-site-ready). */
const LANES = new Set(['test-provision', 'test-site-ready']);

/** The suites that had a baseline at the last commit (a suite first recorded in this change has nothing to translate). */
const SUITES = NODE_SUITES.filter((name) => !NEW_SUITES.includes(name));

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const encoded = (select) => select.replace('$select=', '%24select=').replaceAll(',', '%2C');

/** One line of a baseline (or a request), with each `$select` of a session or of the settings item as it is sent since Prompt 72. Anything else is left as it is. */
export function liveLine(line) {
  let out = line;
  for (const { title, before, now } of GAINED) {
    if (!out.includes(`getbytitle('${title}')`)) continue;
    for (const [old, fresh] of [[before, now], [encoded(before), encoded(now)]]) {
      out = out.replace(new RegExp(`${escape(old)}(?=$|&|\\s)`, 'g'), fresh);
    }
  }
  return out;
}
export const liveText = (text) => text.split('\n').map(liveLine).join('\n');
const liveRequest = (entry) => entry.split('\n').map(liveLine).join('\n');

/** Is this request one Setup sends to make or read back a column of the list (a create's address names no column)? */
const makesNewColumn = (entry) => GAINED.some(({ title, columns }) => entry.includes(`getbytitle('${title}')/fields`)
  && (columns.some((column) => entry.includes(column)) || /\/fields\/(createfieldasxml|getbyid\(|getbyinternalnameortitle\()/.test(entry)));

/**
 * Every node suite on the last commit's tree and on today's. Resolves to Map(suite -> Map(entry -> how many today added)) and the suites where
 * anything else differs (each with its first difference printed).
 */
async function compare() {
  const lastCommit = await exportLastCommit();
  const added = new Map();
  const failures = [];
  try {
    for (const name of SUITES) {
      const loose = new Set([...parse(await readFile(path.join(BASELINE_DIR, `${name}.txt`), 'utf8'))].filter(([, { loose: timed }]) => timed).map(([entry]) => liveLine(entry)));
      const before = (await sequence(name, lastCommit)).map(liveRequest).filter((entry) => !loose.has(entry));
      const now = (await sequence(name, path.join(import.meta.dirname, '..', '..'))).filter((entry) => !loose.has(entry));
      const extra = new Map();
      let [at, from] = [0, 0];
      let first = null;
      while (at < now.length || from < before.length) {
        if (now[at] === before[from]) { at += 1; from += 1; continue; }
        if (at < now.length && makesNewColumn(now[at])) { extra.set(now[at], (extra.get(now[at]) ?? 0) + 1); at += 1; continue; }
        first = { at, today: now[at], then: before[from] };
        break;
      }
      if (first && LANES.has(name)) {
        // Setup makes columns three lists at a time, so a column more on one list moves the others' requests in the interleaving: here the
        // proof is the number of each request, not their order. Every request of the last commit's is sent as many times, and what is
        // sent more is a request that makes or reads back a new column.
        const tally = (entries) => entries.reduce((map, entry) => map.set(entry, (map.get(entry) ?? 0) + 1), new Map());
        const [then, today] = [tally(before), tally(now)];
        const fewer = [...then].filter(([entry, count]) => (today.get(entry) ?? 0) < count);
        const more = [...today].filter(([entry, count]) => count > (then.get(entry) ?? 0)).map(([entry, count]) => [entry, count - (then.get(entry) ?? 0)]);
        if (fewer.length === 0 && more.every(([entry]) => makesNewColumn(entry))) {
          added.set(name, new Map(more));
          console.log(`${name}: ${now.length} requests, each of the last commit's translated as many times (Setup's lanes interleave: not compared in order), and ${more.reduce((sum, [, count]) => sum + count, 0)} that make or read back a new column`);
          continue;
        }
      }
      if (first) {
        failures.push(name);
        console.log(`${name}: first difference at request ${first.at + 1} of today's\n  last commit, translated: ${first.then?.replaceAll('\n', ' + ')}\n  today:                   ${first.today?.replaceAll('\n', ' + ')}`);
        continue;
      }
      added.set(name, extra);
      const count = [...extra.values()].reduce((sum, each) => sum + each, 0);
      console.log(`${name}: ${now.length} requests, the last commit's translated in the same order${count ? `, and ${count} that make or read back a new column` : ''}`);
    }
  } finally {
    await rm(lastCommit, { recursive: true, force: true });
  }
  console.log(`\n${failures.length ? `NOT the same in ${failures.join(', ')}` : 'the same requests, in the same number and order, but for a new column'}`);
  return { added, failures };
}

/** A baseline translated, with today's additions as entries of their own (or added to an entry today's translation already has). */
function translate(text, extra) {
  const lines = liveText(text).split('\n');
  const body = new Map();
  for (const [entry, count] of extra) body.set(entry, count);
  const out = [];
  for (const line of lines) {
    const found = /^(\d+) x (.*)$/.exec(line);
    if (found && body.has(found[2])) { out.push(`${Number(found[1]) + body.get(found[2])} x ${found[2]}`); body.delete(found[2]); continue; }
    out.push(line);
  }
  // (A new entry is a request with its carried reads on lines of their own, as render() writes them.)
  for (const [entry, count] of body) out.push(`${count} x ${entry.split('\n')[0]}`, ...entry.split('\n').slice(1));
  return out.join('\n');
}

async function check(write) {
  const { added, failures } = await compare();
  if (failures.length) { process.exitCode = 1; return; }
  let failed = false;
  const translations = new Map();
  const lastCommit = await exportLastCommit();
  try {
  for (const name of SUITES) {
    const text = await readFile(path.join(BASELINE_DIR, `${name}.txt`), 'utf8');
    const translated = translate(text, added.get(name));
    translations.set(name, { text, translated });
    let found = differences(parse(translated), await recordSuite(name));
    if (found.length && lastCommit) {
      // (A suite that was already red at the last commit: the same entries must differ today, translated, and nothing else.)
      const then = differences(parse(text), await recordSuite(name, {}, { root: lastCommit })).map(liveText);
      if (then.length && JSON.stringify(then) === JSON.stringify(found)) { console.log(`${name}: differs from its baseline exactly as it did at the last commit (${found.length} entr${found.length === 1 ? 'y' : 'ies'}, translated): not this change's`); found = []; }
    }
    console.log(`${name}: ${found.length ? `${found.length} DIFFERENCE${found.length === 1 ? '' : 'S'} from the translation` : 'a fresh recording equals the translation'}${translated === text ? ' (nothing translated)' : ''}`);
    for (const difference of found) console.log(`  ${difference.replaceAll('\n', '\n    ')}`);
    failed ||= found.length > 0;
  }
  } finally { await rm(lastCommit, { recursive: true, force: true }); }
  console.log(`\n${failed ? 'NOT equal' : 'every fresh recording equals its translated baseline'}`);
  if (failed) { process.exitCode = 1; return; }
  if (write) await put(translations);
}

async function put(translations) {
  for (const [name, { text, translated }] of translations) {
    if (translated === text) continue;
    if (text.includes(LIVE_NOTE)) throw new Error(`${name}.txt was translated already.`);
    const lines = translated.split('\n');
    await writeFile(path.join(BASELINE_DIR, `${name}.txt`), [...lines.filter((line) => line.startsWith('#')), LIVE_NOTE, ...lines.filter((line) => !line.startsWith('#'))].join('\n'));
    console.log(`${name}.txt translated`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--order')) process.exitCode = (await compare()).failures.length ? 1 : 0;
  else if (process.argv.includes('--check')) await check(false);
  else if (process.argv.includes('--write')) await check(true);
  else console.log('Use --order, --check or --write (see the top of the file).');
}
