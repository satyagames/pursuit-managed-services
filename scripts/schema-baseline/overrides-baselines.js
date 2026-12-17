// Prompt 65: the proof that the access grid's column changed what the data layer sends in exactly two ways. Schema version 12 adds
// PMSAppSettings.AccessOverrides, and every item read names its list's columns (pms-schema.js selectOf), so each read of the settings item names
// one column more at the end of its `$select` (and a mock's `__next` link of such a read carries it too, encoded). And Setup, on a site it builds
// or completes, makes the column: its own requests (a create and its read-back), in the order Setup makes columns. Nothing else moves. The
// participant page's own build leaves the column out (vite.config.ts defines __PMS_PARTICIPANT__), so the browsers' start-up baselines, which
// are that page's, do not change: this script leaves them alone, and request-baseline.spec.ts proves it.
//
// So every node request baseline is translated, as Phase 20's columns-baselines.js did for its two columns: the suites are run on the last
// commit's tree and on today's, request by request (--order); every request today must be the last commit's, translated, in the same place,
// except requests that make or read back the new column, which today may add. A fresh recording must then equal the translation EXACTLY
// (--check). The baselines are never recorded again.
//
//   node scripts/schema-baseline/overrides-baselines.js --order     every node suite on the last commit's tree and on today's (writes nothing)
//   node scripts/schema-baseline/overrides-baselines.js --check     the same run, then a fresh recording of every node suite against its translation
//   node scripts/schema-baseline/overrides-baselines.js --write     ONLY after --check passed: the translation in place, with a line in the header
//                                                                  of each file it changes. Refuses a file already translated.
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LISTS, selectOf } from '../../migration/src/lib/schema/pms-schema.js';
import { BASELINE_DIR, NODE_SUITES, differences, exportLastCommit, parse, recordSuite } from '../request-baseline.js';
import { sequence } from './select-baselines.js';

export const OVERRIDES_NOTE = '# Amended in Prompt 65: schema version 12 adds PMSAppSettings.AccessOverrides, so each read of the settings item names one column more at the end of its `$select` (encoded too, in a mock\'s `__next` link), and Setup, where it makes columns, makes and reads back this one as well; by scripts/schema-baseline/overrides-baselines.js, after the suites were run on the last commit\'s tree and on today\'s, request by request (in the two Setup suites, whose lanes interleave, as many of each request, not in order), and a fresh recording equalled the translation exactly. Nothing else was changed.';

/** The list, the column it gained, and its `$select` before and since. */
const GAINED = [['appsettings', 'AccessOverrides']].map(([key, column]) => {
  const now = selectOf(key);
  if (!now.endsWith(`,${column}`)) throw new Error(`${key}: ${column} is not the last column of ${now}`);
  return { key, title: LISTS[key].title, column, before: now.slice(0, -(column.length + 1)), now };
});

/** The suites where Setup makes columns in lanes side by side (test-provision, test-site-ready). */
const LANES = new Set(['test-provision', 'test-site-ready']);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const encoded = (select) => select.replace('$select=', '%24select=').replaceAll(',', '%2C');

/** One line of a baseline (or a request), with each `$select` of the settings item as it is sent since Prompt 65. Anything else is left as it is. */
export function overridesLine(line) {
  let out = line;
  for (const { title, before, now } of GAINED) {
    if (!out.includes(`getbytitle('${title}')`)) continue;
    for (const [old, fresh] of [[before, now], [encoded(before), encoded(now)]]) {
      out = out.replace(new RegExp(`${escape(old)}(?=$|&|\\s)`, 'g'), fresh);
    }
  }
  return out;
}
export const overridesText = (text) => text.split('\n').map(overridesLine).join('\n');
const overridesRequest = (entry) => entry.split('\n').map(overridesLine).join('\n');

/** Is this request one Setup sends to make or read back a column of the list (a create's address names no column)? */
const makesNewColumn = (entry) => GAINED.some(({ title, column }) => entry.includes(`getbytitle('${title}')/fields`)
  && (entry.includes(column) || /\/fields\/(createfieldasxml|getbyid\()/.test(entry)));

/**
 * Every node suite on the last commit's tree and on today's. Resolves to Map(suite -> Map(entry -> how many today added)) and the suites where
 * anything else differs (each with its first difference printed).
 */
async function compare() {
  const lastCommit = await exportLastCommit();
  const added = new Map();
  const failures = [];
  try {
    for (const name of NODE_SUITES) {
      const loose = new Set([...parse(await readFile(path.join(BASELINE_DIR, `${name}.txt`), 'utf8'))].filter(([, { loose: timed }]) => timed).map(([entry]) => overridesLine(entry)));
      const before = (await sequence(name, lastCommit)).map(overridesRequest).filter((entry) => !loose.has(entry));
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
        // sent more is a request that makes or reads back the new column.
        const tally = (entries) => entries.reduce((map, entry) => map.set(entry, (map.get(entry) ?? 0) + 1), new Map());
        const [then, today] = [tally(before), tally(now)];
        const fewer = [...then].filter(([entry, count]) => (today.get(entry) ?? 0) < count);
        const more = [...today].filter(([entry, count]) => count > (then.get(entry) ?? 0)).map(([entry, count]) => [entry, count - (then.get(entry) ?? 0)]);
        if (fewer.length === 0 && more.every(([entry]) => makesNewColumn(entry))) {
          added.set(name, new Map(more));
          console.log(`${name}: ${now.length} requests, each of the last commit's translated as many times (Setup's lanes interleave: not compared in order), and ${more.reduce((sum, [, count]) => sum + count, 0)} that make or read back the new column`);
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
      console.log(`${name}: ${now.length} requests, the last commit's translated in the same order${count ? `, and ${count} that make or read back the new column` : ''}`);
    }
  } finally {
    await rm(lastCommit, { recursive: true, force: true });
  }
  console.log(`\n${failures.length ? `NOT the same in ${failures.join(', ')}` : 'the same requests, in the same number and order, but for the new column'}`);
  return { added, failures };
}

/** A baseline translated, with today's additions as entries of their own (or added to an entry today's translation already has). */
function translate(text, extra) {
  const lines = overridesText(text).split('\n');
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
  for (const name of NODE_SUITES) {
    const text = await readFile(path.join(BASELINE_DIR, `${name}.txt`), 'utf8');
    const translated = translate(text, added.get(name));
    translations.set(name, { text, translated });
    const found = differences(parse(translated), await recordSuite(name));
    console.log(`${name}: ${found.length ? `${found.length} DIFFERENCE${found.length === 1 ? '' : 'S'} from the translation` : 'a fresh recording equals the translation'}${translated === text ? ' (nothing translated)' : ''}`);
    for (const difference of found) console.log(`  ${difference.replaceAll('\n', '\n    ')}`);
    failed ||= found.length > 0;
  }
  console.log(`\n${failed ? 'NOT equal' : 'every fresh recording equals its translated baseline'}`);
  if (failed) { process.exitCode = 1; return; }
  if (write) await put(translations);
}

async function put(translations) {
  for (const [name, { text, translated }] of translations) {
    if (translated === text) continue;
    if (text.includes(OVERRIDES_NOTE)) throw new Error(`${name}.txt was translated already.`);
    const lines = translated.split('\n');
    await writeFile(path.join(BASELINE_DIR, `${name}.txt`), [...lines.filter((line) => line.startsWith('#')), OVERRIDES_NOTE, ...lines.filter((line) => !line.startsWith('#'))].join('\n'));
    console.log(`${name}.txt translated`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (process.argv.includes('--order')) process.exitCode = (await compare()).failures.length ? 1 : 0;
  else if (process.argv.includes('--check')) await check(false);
  else if (process.argv.includes('--write')) await check(true);
  else console.log('Use --order, --check or --write (see the top of the file).');
}
