// Prompt 44: package.json's scripts, and the test manifest npm test runs.
//   1. No key of `scripts` is written twice. JSON.parse keeps the last of two and says nothing, so a second "perf" quietly replaces the
//      first: the check reads the file's text.
//   2. Every scripts/test-*.js is in a group of scripts/tests.manifest.json or in its `excluded` list with a reason, so no test is forgotten and a
//      new one cannot be added without saying where it runs; every file the manifest names exists; a file is in one group at most.
//   3. npm test and the per-area scripts (test:report, test:charts...) run through scripts/run-tests.js, from the manifest.
// Run: node --test scripts/test-package-scripts.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageText = readFileSync(path.join(ROOT, 'package.json'), 'utf8');

/**
 * The keys of one object of a JSON text, in order and with repeats, found by walking the text (strings and nesting understood), so that a key
 * written twice is seen. `at` is the path of keys to the object, e.g. ['scripts'].
 */
export function keysOf(text, at) {
  let index = 0;
  const space = () => { while (/\s/.test(text[index])) index += 1; };
  const string = () => {
    let out = '';
    index += 1;
    while (text[index] !== '"') {
      if (text[index] === '\\') { out += text.slice(index, index + 2); index += 2; } else { out += text[index]; index += 1; }
    }
    index += 1;
    return JSON.parse(`"${out}"`);
  };
  /** Reads one value; returns the keys of the object at `want` when it reaches it. */
  const value = (trail) => {
    space();
    if (text[index] === '{') {
      index += 1;
      const keys = [];
      let found = null;
      space();
      if (text[index] === '}') { index += 1; return { keys, found }; }
      for (;;) {
        space();
        const key = string();
        keys.push(key);
        space();
        index += 1; // (the colon)
        const inner = value([...trail, key]);
        found ??= inner.found;
        space();
        if (text[index] === ',') { index += 1; continue; }
        index += 1; // (the closing brace)
        break;
      }
      return { keys, found: found ?? (trail.length === at.length && trail.every((key, n) => key === at[n]) ? keys : null) };
    }
    if (text[index] === '[') {
      index += 1;
      let found = null;
      space();
      if (text[index] === ']') { index += 1; return { keys: [], found }; }
      for (;;) {
        found ??= value(trail).found;
        space();
        if (text[index] === ',') { index += 1; continue; }
        index += 1;
        break;
      }
      return { keys: [], found };
    }
    if (text[index] === '"') { string(); return { keys: [], found: null }; }
    while (index < text.length && !/[,}\]\s]/.test(text[index])) index += 1;
    return { keys: [], found: null };
  };
  return value([]).found ?? [];
}

/** The keys written more than once. */
export const repeated = (keys) => [...new Set(keys.filter((key, at) => keys.indexOf(key) !== at))];

describe('package.json', () => {
  it('writes no key of "scripts" twice', () => {
    assert.deepEqual(repeated(keysOf(packageText, ['scripts'])), [], 'a key written twice: JSON keeps only the last');
  });

  it('the check can fail: a key written twice is found, and one written once is not', () => {
    const text = '{ "name": "x", "scripts": { "perf": "a", "b": "{\\"perf\\": 1}", "perf": "a" }, "other": { "perf": 1, "perf": 2 } }';
    assert.deepEqual(keysOf(text, ['scripts']), ['perf', 'b', 'perf']);
    assert.deepEqual(repeated(keysOf(text, ['scripts'])), ['perf']);
    assert.deepEqual(repeated(keysOf('{ "scripts": { "a": "1", "b": "2" } }', ['scripts'])), []);
  });
});

/** What package.json's hand-written `test` ran when Prompt 44 began (pms-43, 842d9e4), by name: npm test must still run each of them. */
const BEFORE_44 = `reply-format fewer-calls paging sign-in-again sessions store sharepoint session theme foundation pager effects confetti-plan hub-moment
hub-look participant-storage participant-waits seeds admin-today admin-icons admin-look admin-palette admin-defaults today-view
admin-content admin-content-views admin-results session-delete brand brand-studio-view brand-studio-embedded brand-storage bundle-budget
polling live-display live-view leader-report leader-report-pdf participant-names unsupported oracle review-9a review-9b site-override
third-party-notices request-baseline deploy-settings list-namespace settings-file setup-deployment schema-baseline schema list-keys
schema-version lists-reference named-reads duplicates shown-names column-names schema-upgrade fake-site provision provision-prefix
site-ready setup-admins text-limits sample-pictures release-docs results-chart-model results-palette participant-contrast results-wall
results-chart-fit present-fit page-watch results-export leader-report-charts ux-12 export-summary leader-report-glance results-pack
results-csv module-headers check-docs data-surface data-modules modules-map project-map motion-plan aop-motion finale-motion motion-engine
motion-switch confidence-check access users sessions-plan scope guest-group index-math session-summary leader-dashboard hide-names
access-recheck hardening reporting-settings aop-math aop-view aop-editor aop-results guest-picture site-access-words site-access site-sync
access-message`.split(/\s+/).map((name) => `scripts/test-${name}.js`);
/** The tests Prompt 44 added to npm test. */
const ADDED_44 = ['scripts/test-package-scripts.js', 'scripts/test-boundaries.js', 'scripts/test-admin-router.js', 'scripts/test-unused-exports.js', 'scripts/test-admin-workspace.js']
  .filter((file) => existsSync(path.join(ROOT, file)));
/** Prompt 46: nb(), toLines(), Today's lines and the markup of PageHead and Lines. */
const ADDED_46 = ['scripts/test-text-wrap.js'];
const ADDED_47 = ['scripts/test-today-sessions.js'];
/** Prompt 48: Clients and an empty first read. */
const ADDED_48 = ['scripts/test-admin-clients-read.js'];
/** Prompt 49: editing a session. */
const ADDED_49 = ['scripts/test-session-edit.js'];
// Prompt 50, Phase A: Setup's Overview and rail rules.
// Prompt 51, Phase C: the admin's one loader, and the scan that every reading screen uses it.
const ADDED_51 = ['scripts/test-loader-core.js', 'scripts/test-loader-use.js'];
const ADDED_50 = ['scripts/test-setup-overview.js', 'scripts/test-setup-destructive.js', 'scripts/test-setup-sessions.js', 'scripts/test-setup-clients.js', 'scripts/test-setup-orphans.js', 'scripts/test-setup-pins.js', 'scripts/test-setup-backup.js', 'scripts/test-setup-activity.js'];

// Prompt 52, Phase 1: the Figma admin v2 set's tokens, Inter and type scale.
const ADDED_52 = ['scripts/test-admin-v2.js', 'scripts/test-today-day.js', 'scripts/test-clients-list.js', 'scripts/test-session-end.js', 'scripts/test-team-access.js', 'scripts/test-activities-view.js', 'scripts/test-guests-view.js', 'scripts/test-brand-view.js'];
// Prompt 52, Phase 3: schema version 10, and each session's own activities.
const ADDED_52_3 = ['scripts/test-schema-10.js', 'scripts/test-session-activities.js', 'scripts/test-setup-own-activities.js'];
// Prompt 54: the brand templates (schema version 11, the data calls and the roles; the later phases add theirs here).
const ADDED_54 = ['scripts/test-schema-11.js', 'scripts/test-templates-data.js', 'scripts/test-brand-look.js', 'scripts/test-templates-list.js', 'scripts/test-template-starters.js', 'scripts/test-template-use.js', 'scripts/test-setup-starters.js'];
/** Prompt 56 (the Figma Dec 11 update): Phase 6's check that Setup is in the admin's design language. */
const ADDED_56 = ['scripts/test-setup-look.js'];
/** Prompt 58 (the second Figma Dec 11 set): Phase 1's rules of the admin's own fields (a month's weeks, the times, the keys of a list, where a list opens). */
const ADDED_58 = ['scripts/test-field-rules.js', 'scripts/test-copy-into.js'];
const ADDED_59 = ['scripts/test-chart-geometry.js'];
// Prompt 62: the Deloitte brand rules.
const ADDED_62 = ['scripts/test-deloitte-brand-rules.js'];
// Prompt 63: the Dec 15 admin changes, the one popover card, drag to rank.
const ADDED_63 = ['scripts/test-dec15-admin.js', 'scripts/test-info-popover.js', 'scripts/test-drag-rank.js'];
// Prompt 65: the site owner's access grid (its rules, the guard, Setup's save, the Part 5 screens).
const ADDED_65 = ['scripts/test-access-overrides.js'];
// Prompt 66: a Super admin can always Go live; guests and codes before going live; the settings while live.
const ADDED_66 = ['scripts/test-golive-access.js', 'scripts/test-guests-before-live.js', 'scripts/test-settings-live.js'];
const ADDED_67 = ['scripts/test-dashboard-calculations.js'];
const ADDED_68 = ['scripts/test-plan-limits.js'];
// (Prompt 69: the mail outbox, Send and its checks; schema version 13; the local server's stand-in for the flow.)
const ADDED_69 = ['scripts/test-schema-13.js'];
// (Prompt 70: Send straight through SharePoint Server's own SendEmail. Prompt 69's test-mail-queue.js and test-mail-flow-standin.js went with the queue
// and the flow's stand-in; these replace them.)
const ADDED_70 = ['scripts/test-mail-send.js', 'scripts/test-send-email.js'];
/** Prompt 71: the one rule for a session's status, every screen's word, and the scans that keep it one rule. */
const ADDED_71 = ['scripts/test-session-status.js'];
/** Prompt 72: many sessions live at the same time (the session's own live columns, the one rule, Go live, the participant's routing). */
const ADDED_72 = ['scripts/test-multi-live.js', 'scripts/test-go-live.js', 'scripts/test-participant-live.js', 'scripts/test-live-now.js', 'scripts/test-setup-live.js'];
/** Prompt 73: a full backup and its restore (the round trip, the resume, the old file, the older site, the secrets, the large site, the orphans). */
const ADDED_73 = ['scripts/test-setup-restore.js', 'scripts/test-setup-restore-card.js', 'scripts/test-setup-patient.js', 'scripts/test-setup-backup-note.js'];
const ADDED_74 = ['scripts/test-participant-access.js', 'scripts/test-ipad-guard.js', 'scripts/test-participant-no-access.js', 'scripts/test-readme.js'];
/** Prompt 75: the results of a client by email, and the report library. (Its files were in the manifest and missing here: added by Prompt 77.) */
const ADDED_75 = ['scripts/test-eml-draft.js', 'scripts/test-mail-domains-setting.js', 'scripts/test-report-files.js', 'scripts/test-results-email-step.js', 'scripts/test-results-files.js', 'scripts/test-results-guard.js', 'scripts/test-results-mail.js', 'scripts/test-results-send.js'];
/** Prompt 77: the people who wait for the site groups, added from Setup. */
const ADDED_77 = ['scripts/test-site-groups-sync.js', 'scripts/test-restore-follow-up.js'];
/** Prompt 78: the Live display is the wall. (Its files were in the manifest and missing here: added by Prompt 79.) */
const ADDED_78 = ['scripts/test-wall-brand.js', 'scripts/test-live-display-78.js'];
/** Prompt 79: the wall's layout. */
const ADDED_79 = ['scripts/test-live-display-79.js'];
/** Prompt 80: the compact Send by email dialog, and its two buttons in the Download dialog. */
const ADDED_80 = ['scripts/test-results-email-dialog.js'];

describe('the test manifest (scripts/tests.manifest.json)', async () => {
  const { allFiles, filesFor, readManifest } = await import('./run-tests.js');
  const manifest = readManifest();
  const grouped = Object.values(manifest.groups).flat();
  const onDisk = readdirSync(path.join(ROOT, 'scripts')).filter((name) => /^test-.*\.js$/.test(name)).map((name) => `scripts/${name}`);

  it('has the ten groups the brief names', () => {
    assert.deepEqual(Object.keys(manifest.groups), ['schema', 'data', 'admin', 'results', 'exports', 'brand', 'setup', 'motion', 'participant', 'release']);
  });

  it('puts every scripts/test-*.js in one group, or in excluded with a reason', () => {
    const nowhere = onDisk.filter((file) => !grouped.includes(file) && !(file in manifest.excluded));
    assert.deepEqual(nowhere, [], 'a test file in no group: add it to a group of scripts/tests.manifest.json, or to excluded with why');
    const twice = grouped.filter((file, at) => grouped.indexOf(file) !== at);
    assert.deepEqual(twice, [], 'a file in two groups');
    const both = grouped.filter((file) => file in manifest.excluded);
    assert.deepEqual(both, [], 'a file both run and excluded');
    for (const [file, why] of Object.entries(manifest.excluded)) assert.ok(typeof why === 'string' && why.length > 20, `${file}: say why it is excluded`);
  });

  it('names only files that exist', () => {
    const named = [...grouped, ...Object.values(manifest.suites).flat(), ...Object.keys(manifest.excluded)];
    assert.deepEqual(named.filter((file) => !existsSync(path.join(ROOT, file))), []);
  });

  it('runs, as npm test, exactly what the hand-written list ran, and the tests Prompt 44 (and 46, 47, 48, 49, 50, 51, 52, 54, 56, 58, 59, 62, 63, 65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 77, 78, 79, 80) added', () => {
    assert.deepEqual([...allFiles(manifest)].sort(), [...BEFORE_44, ...ADDED_44, ...ADDED_46, ...ADDED_47, ...ADDED_48, ...ADDED_49, ...ADDED_50, ...ADDED_51, ...ADDED_52, ...ADDED_52_3, ...ADDED_54, ...ADDED_56, ...ADDED_58, ...ADDED_59, ...ADDED_62, ...ADDED_63, ...ADDED_65, ...ADDED_66, ...ADDED_67, ...ADDED_68, ...ADDED_69, ...ADDED_70, ...ADDED_71, ...ADDED_72, ...ADDED_73, ...ADDED_74, ...ADDED_75, ...ADDED_77, ...ADDED_78, ...ADDED_79, ...ADDED_80].sort());
  });

  it('gives every per-area npm script its suite, made of files the manifest knows, and package.json runs them all through scripts/run-tests.js', () => {
    const scripts = JSON.parse(packageText).scripts;
    assert.equal(scripts.test, 'node scripts/run-tests.js');
    for (const [name, files] of Object.entries(manifest.suites)) {
      assert.equal(scripts[name], `node scripts/run-tests.js --suite ${name}`, `npm run ${name} reads its suite`);
      for (const file of files) assert.ok(grouped.includes(file) || file in manifest.excluded, `${name}: ${file} is in a group or excluded`);
      assert.deepEqual(filesFor(['--suite', name], manifest), files);
    }
    const handWritten = Object.entries(scripts).filter(([, command]) => /node --test /.test(command)).map(([name]) => name);
    assert.deepEqual(handWritten, [], 'a script with its own list of test files: give it a suite in the manifest');
  });

  it('the check can fail: a file in no group, and one in two, are found', () => {
    const broken = { ...manifest, groups: { ...manifest.groups, admin: manifest.groups.admin.slice(1), release: [...manifest.groups.release, manifest.groups.schema[0]] } };
    const lost = manifest.groups.admin[0];
    const flat = Object.values(broken.groups).flat();
    assert.ok(!flat.includes(lost) && !(lost in broken.excluded), 'the first admin file is in no group');
    assert.ok(flat.filter((file) => file === manifest.groups.schema[0]).length === 2, 'the first schema file is in two');
  });
});
