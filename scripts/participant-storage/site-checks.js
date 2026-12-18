// The participant storage suite, part 4: a site that lacks a column, the SharePoint self-test, the multi-line text limit, the pager rule
// the storage relies on, and the source guards (Prompt 51, Phase F: moved unchanged out of scripts/test-participant-storage.js, which runs
// it).
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import {
  MAX_TEXT_LENGTH, MAX_WRONG_TRIES, chooseGraded, gradedRecord, gradedStateFromRecord, isRecordSettled, retryGraded, startGraded,
} from '../../migration/src/lib/participant/pager-logic.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { PROBE_LENGTH, PROBE_YESNO, schemaSpecs, selfTestProbes } from '../../migration/src/lib/setup/setup-checks.js';
import { PHASE_4_COLUMNS, TITLE, createSharePointFake, plainTitles } from '../sharepoint-fake.js';
import { ROOT, measured, liveSharePoint, testStore, newVisit, visitOf, answer, useLocal } from './fixtures.js';

// ---- A site that lacks a column ---------------------------------------------------------------------
// (Until Phase 10c-1 the first test here ran everything the legacy app did on such a site. The legacy app left the branch, and the
// functions only it called with it; what is left is what the new pages say when a column they need is missing.)

// Schema v2 (Phase 10c-2b): every column must exist. Until then thirteen columns (those added in Phase 4) were optional to the data layer
// and to the checks; a write that needed one the list lacked failed by naming it, and any other write went through. Now a list that lacks
// any column is refused before anything is written to it, and both checks name every missing column alike. The fakes and the calls are
// the ones those tests made (the same thirteen columns taken away), so what is sent is what was sent, under the new names.
describe('every column must exist', () => {
  it('a write to a list that lacks a column is refused before anything is sent, even when the record does not carry that column', async () => {
    const fake = createSharePointFake({ without: PHASE_4_COLUMNS });
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    await assert.rejects(ds.createSection({ id: 's', title: 'S', order: 1, enabled: true, industryTags: [], questionIds: [], clientId: 'c' }),
      new RegExp(`${TITLE.sections} is missing the internal column ClientId\\.`));
    await assert.rejects(ds.createClient({ id: 'c', name: 'C' }), new RegExp(`${TITLE.clients} is missing the internal column Slug\\.`), 'a client that carries no theme is refused all the same');
    await assert.rejects(ds.createQuestion({ id: 'q', sectionId: 's', type: 'single-select', prompt: 'Q', optionIds: [], order: 1 }),
      new RegExp(`${TITLE.questions} is missing the internal column Layout\\.`));
    assert.equal(fake.count((entry) => entry.method === 'POST' && entry.list), 0, 'nothing was sent to a list');
  });

  it('both checks name every missing column, and every missing list; Setup\'s says how to make each, Today\'s names it only', async () => {
    const fake = createSharePointFake({ without: [...PHASE_4_COLUMNS, 'visitorroster', 'tracks.RestartSectionId'] });
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    const report = plainTitles(await ds.checkSharePointSchema({ specs: schemaSpecs }));
    const flat = report.flatMap((list) => list.problems.map((problem) => `${list.list}.${problem.column} | ${problem.type} | ${problem.problem}`));
    assert.deepEqual(flat.filter((line) => !line.includes(TITLE.visitorroster)), [
      `${TITLE.clients}.Slug | Single line of text | Missing.`,
      `${TITLE.clients}.ThemeJson | Multiple lines of text, plain text | Missing.`,
      `${TITLE.clients}.ThemeVersion | Number | Missing.`,
      `${TITLE.clients}.Status | Single line of text | Missing.`,
      `${TITLE.sessions}.ActivityFlow | Single line of text | Missing.`,
      `${TITLE.sections}.ClientId | Single line of text, indexed | Missing.`,
      `${TITLE.sections}.Description | Multiple lines of text, plain text | Missing.`,
      `${TITLE.questions}.Layout | Single line of text | Missing.`,
      `${TITLE.options}.ImageUrl | Single line of text | Missing.`,
      `${TITLE.tracks}.RestartSectionId | Single line of text | Missing.`,
      `${TITLE.appsettings}.ActiveClientId | Single line of text | Missing.`,
      `${TITLE.appsettings}.ActivatedAt | Date and Time, shown as Date & Time | Missing.`,
      `${TITLE.responses}.TrackId | Single line of text, indexed | Missing.`,
      `${TITLE.responses}.ClientId | Single line of text | Missing.`,
    ]);
    assert.deepEqual(report.find((list) => list.list === TITLE.visitorroster).problems, [{ column: null, type: null, problem: `The list "${TITLE.visitorroster}" does not exist.` }]);
    assert.equal(report.filter((list) => list.ready).map((list) => list.list).join(), `${TITLE.qrtokens},${TITLE.uservisitlogs},${TITLE.adminusers},${TITLE.users},${TITLE.roleassignments},${TITLE.auditlog},${TITLE.sessionsummary},${TITLE.brandtemplates},${TITLE.mailoutbox}`); // (mailoutbox: Prompt 69)
    assert.equal(fake.count((entry) => entry.method !== 'GET'), 0, 'the check only reads');
    const today = plainTitles(await ds.checkSharePointSchema()).flatMap((list) => list.problems.map((problem) => `${list.list}.${problem.column} | ${problem.type} | ${problem.problem}`));
    assert.deepEqual(today, flat.map((line) => line.replace(/ \| [^|]+ \| Missing\.$/, ' | null | Missing.')));
  });

  it('both checks catch a wrong type, a missing index, rich text, a column of words made as a Choice, a required column and an AppId that is not', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    assert.equal((await ds.checkSharePointSchema({ specs: schemaSpecs })).every((list) => list.ready), true, 'the full schema is ready');
    assert.equal((await ds.checkSharePointSchema()).every((list) => list.ready), true, 'and so is Today\'s check of it');
    const field = (list, column) => fake.fields.get(list).find((entry) => entry.InternalName === column);
    field('responses', 'TrackId').Indexed = false;
    field('clients', 'ThemeJson').RichText = true;
    field('clients', 'ThemeVersion').TypeAsString = 'Text';
    field('sections', 'ClientId').Required = true;
    field('questions', 'Layout').TypeAsString = 'Choice';
    field('adminusers', 'AppId').Required = false;
    field('sessions', 'SessionDate').DisplayFormat = 0;
    const problems = async (options) => plainTitles(await ds.checkSharePointSchema(options)).flatMap((list) => list.problems.map((problem) => `${list.list}.${problem.column}: ${problem.problem}`));
    const expected = [
      `${TITLE.clients}.ThemeJson: Must be plain text with append-only disabled.`,
      `${TITLE.clients}.ThemeVersion: Wrong type: it is Single line of text.`,
      `${TITLE.sections}.ClientId: Must not be required.`,
      `${TITLE.questions}.Layout: Wrong type: it is Choice.`,
      `${TITLE.adminusers}.AppId: Not required: every item must have one.`,
      `${TITLE.responses}.TrackId: Not indexed.`,
    ];
    // Setup's check also says a date shown as Date Only (it can come back as the day before); Today's knows kinds and indexes, not formats.
    assert.deepEqual(await problems({ specs: schemaSpecs }), [...expected.slice(0, 2), `${TITLE.sessions}.SessionDate: Shows the date only: make it Date & Time.`, ...expected.slice(2)]);
    assert.deepEqual(await problems(), expected);
  });
});

// ---- The setup page's self-test -------------------------------------------------------------------

describe('the SharePoint self-test', () => {
  it('creates, updates, reads back, is refused a duplicate, lists, and deletes everything it made', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    const seen = [];
    const steps = await ds.runParticipantSelfTest((step) => seen.push(step.name));
    assert.deepEqual(steps.map((step) => [step.name, step.pass, step.requests]), [
      ['Create a participant item', true, 2], // the write token, the create (no item type since Prompt 26)
      ['Update it with one write, no read', true, 1],
      ['Read it back by TrackId', true, 1],
      ['A second create with the same AppId is refused', true, 1],
      ['List the session with one query', true, 1],
      ['Two reads in one request ($batch)', true, 1],
      ['Delete everything it made', true, 3],
    ]);
    assert.deepEqual(seen, steps.map((step) => step.name));
    assert.equal(fake.lists.get('responses').length, 0, 'nothing is left behind');
  });

  // ---- Phase 9b (G): what this tenant does with a Yes/No filter and with a long $filter, found by reading and reporting only ----------------
  // The Used column is filtered as `Used eq 'false'` by everything that looks for codes nobody scanned (End session, Go live, disabling a guest), and the
  // mock only compares strings; and a few reads send many ids in one address. Neither has been seen on the real tenant, so the self-test (test site only)
  // asks it: three spellings of the Yes/No filter on a small read, and a $filter that grows from 1,000 to 4,000 characters on the one-item AppSettings list.
  // They never write, never fail the self-test, and are not run on the local server.
  describe('Phase 9b (G): the self-test\'s two read-only probes of the tenant', () => {
    // (The Setup page hands the self-test these two as extra steps: lib/setup/setup-checks.js, which the participant page does not carry.)
    const run = async (arrange = () => {}) => {
      const fake = createSharePointFake();
      fake.install();
      ds.configure({ sharePoint: fake.settings });
      arrange(fake);
      const steps = await ds.runParticipantSelfTest(() => {}, selfTestProbes(ds.probeSharePointRead));
      return { fake, steps, yesNo: steps.find((step) => step.name === PROBE_YESNO), length: steps.find((step) => step.name === PROBE_LENGTH) };
    };

    it('they come after the batch step and before the clean-up, as steps of the same run: 9 steps, 19 requests', async () => {
      const { steps } = await run();
      assert.deepEqual(steps.map((step) => [step.name, step.pass, step.requests]), [
        ['Create a participant item', true, 2], ['Update it with one write, no read', true, 1], ['Read it back by TrackId', true, 1],
        ['A second create with the same AppId is refused', true, 1], ['List the session with one query', true, 1], ['Two reads in one request ($batch)', true, 1],
        [PROBE_YESNO, true, 3], [PROBE_LENGTH, true, 6], ['Delete everything it made', true, 3],
      ]);
      assert.equal(steps.reduce((sum, step) => sum + step.requests, 0), 19);
    });

    it('a site that accepts everything says so: all three spellings, and the longest filter it was asked, with the length of the address', async () => {
      const { yesNo, length } = await run();
      assert.equal(yesNo.pass, true);
      assert.match(yesNo.detail, /Used eq 'false': accepted/);
      assert.match(yesNo.detail, /Used eq 0: accepted/);
      assert.match(yesNo.detail, /Used eq false: accepted/);
      assert.doesNotMatch(yesNo.detail, /refused/);
      assert.equal(length.pass, true);
      assert.match(length.detail, /accepted a \$filter of up to 4,0\d\d characters/);
      assert.match(length.detail, /the six lengths 1,000 to 4,000 were all accepted/);
    });

    it('a site that refuses a spelling or a long filter says which, with what it answered, and the longest it did accept', async () => {
      const { yesNo, length, steps } = await run((fake) => {
        fake.failNext({ status: 400, times: 99, message: 'The expression "Used eq 0" is not valid.', when: (entry) => entry.list === 'qrtokens' && /Used eq 0/.test(entry.query) });
        fake.failNext({ status: 400, times: 99, message: 'The expression "Used eq false" is not valid.', when: (entry) => entry.list === 'qrtokens' && /Used eq false/.test(entry.query) });
        fake.failNext({ status: 400, times: 99, message: 'The URL is too long.', when: (entry) => entry.list === 'appsettings' && entry.url.length > 2_300 });
      });
      assert.match(yesNo.detail, /Used eq 'false': accepted/);
      assert.match(yesNo.detail, /Used eq 0: refused \(400: The expression "Used eq 0" is not valid\.\)/);
      assert.match(yesNo.detail, /Used eq false: refused \(400: The expression "Used eq false" is not valid\.\)/);
      assert.match(length.detail, /accepted a \$filter of up to 2,0\d\d characters/);
      assert.match(length.detail, /refused one of 2,5\d\d \(400: The URL is too long\.\)/);
      assert.equal(yesNo.pass && length.pass, true, 'a probe only reports');
      assert.ok(steps.every((step) => step.pass), 'and the self-test still passes');
      assert.equal(length.requests, 4, 'it stops at the first refusal (1,000, 1,500 and 2,000 accepted, 2,500 refused)');
    });

    it('whatever the site answers, it says that nothing depends on it: the app does not filter on a Yes/No column (Phase 10c-2a)', async () => {
      const NOTHING = /The app does not filter on a Yes\/No column \(it reads a session's codes and tests them itself\), so nothing depends on these answers\.$/;
      assert.match((await run()).yesNo.detail, NOTHING);
      const { yesNo } = await run((fake) => fake.failNext({ status: 400, times: 99, message: 'Cannot convert.', when: (entry) => entry.list === 'qrtokens' && /Used eq 'false'/.test(entry.query) }));
      assert.match(yesNo.detail, /Used eq 'false': refused \(400: Cannot convert\.\)/);
      assert.match(yesNo.detail, NOTHING);
      assert.doesNotMatch(yesNo.detail, /will fail on this site|what the app sends/);
      assert.equal(yesNo.pass, true);
    });

    it('only reads: not one write goes to any list but the self-test\'s own Responses item, and QRTokens and AppSettings are only read', async () => {
      const { fake } = await run();
      const others = fake.requests.flatMap((entry) => [entry, ...(entry.parts ?? [])]).filter((entry) => ['qrtokens', 'appsettings'].includes(entry.list));
      assert.ok(others.length >= 9, 'the three and the six reads');
      assert.ok(others.every((entry) => entry.method === 'GET'));
      assert.deepEqual([fake.lists.get('qrtokens').length, fake.lists.get('appsettings').map((row) => row.AppId)], [0, ['default']], 'and nothing was created there (the one item is the one Setup made)');
    });

    it('is not run on the local server, which has neither (the steps are only run on SharePoint, and the question refuses to be asked there)', async () => {
      useLocal();
      const steps = await ds.runParticipantSelfTest(() => {}, selfTestProbes(ds.probeSharePointRead));
      assert.equal(steps.some((step) => /^Probe/.test(step.name)), false);
      assert.ok(steps.every((step) => step.pass));
      await assert.rejects(ds.probeSharePointRead('qrtokens', '$top=1'), /SharePoint mode is not enabled/);
    });

    it('a question that cannot be asked is an answer, not an error: it never throws, whatever the site does', async () => {
      const { fake } = await run();
      fake.failNext({ status: 503, times: 99, when: (entry) => entry.list === 'qrtokens' });
      const answer = await ds.probeSharePointRead('qrtokens', '$top=1');
      assert.equal(answer.ok, false);
      assert.match(answer.message, /\S/);
    });
  });

  it('fails, and still cleans up, when AppId does not enforce unique values', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    fake.fields.get('responses').find((field) => field.InternalName === 'AppId').EnforceUniqueValues = false;
    const steps = await ds.runParticipantSelfTest();
    const duplicate = steps.find((step) => step.name.startsWith('A second create'));
    assert.equal(duplicate.pass, false);
    assert.match(duplicate.detail, /Enforce unique values/);
    assert.equal(steps.find((step) => step.name.startsWith('Read it back')).pass, true);
    assert.equal(steps.find((step) => step.name.includes('$batch')).pass, true, 'the batch step checks the batch, not the duplicate');
    assert.equal(steps.at(-1).pass, true);
    assert.equal(fake.lists.get('responses').length, 0);
  });

  it('says so when the site does not answer $batch, and what that costs, without failing the rest', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    fake.failNext({ status: 400, times: 99, message: 'Batch is not enabled.', when: (entry) => entry.path.endsWith('/$batch') });
    const steps = await ds.runParticipantSelfTest();
    const batch = steps.find((step) => step.name.includes('$batch'));
    assert.equal(batch.pass, false);
    // Phase 10c-2a, G: the setting is "batch": false in pms-config.txt (Phase 10b). The sentence still named public/config.js, a file
    // that left with the legacy pages, so whoever read it was sent to a file that does not exist.
    assert.match(batch.detail, /refused the batch request \(400\).*a QR scan costs 13 requests instead of 8 \(set "batch": false in pms-config\.txt\), and still works/);
    assert.doesNotMatch(batch.detail, /public\/config/);
    assert.deepEqual(steps.filter((step) => step !== batch).map((step) => step.pass), [true, true, true, true, true, true]);
    assert.equal(fake.lists.get('responses').length, 0);
  });

  it('reports the step that fails when the list refuses writes, and leaves nothing behind', async () => {
    const fake = createSharePointFake();
    fake.install();
    ds.configure({ sharePoint: fake.settings });
    fake.failNext({ status: 403, times: 99, message: 'Access denied.', when: (entry) => entry.list === 'responses' && entry.method === 'POST' });
    const steps = await ds.runParticipantSelfTest();
    assert.deepEqual(steps.map((step) => step.pass), [false, true]);
    assert.match(steps[0].detail, /Access denied/);
  });
});

// ---- The text column limit -------------------------------------------------------------------------

describe('the multi-line text limit', () => {
  const uuid = () => crypto.randomUUID();
  const at = '2026-10-11T12:00:00.000Z';
  /** The worst text there is for JSON: every character doubles when escaped. */
  const worstText = '"'.repeat(MAX_TEXT_LENGTH);

  it('an open-text answer is capped at 1000 characters: validated in the pager, capped at the door, refused by the adapter', async () => {
    assert.equal(MAX_TEXT_LENGTH, 1000);
    assert.equal(ds.MAX_ANSWER_TEXT, 1000);
    const { fake, session } = await liveSharePoint();
    const track = await newVisit(session.id);
    const fields = { trackId: track.id, sessionId: session.id, clientId: 'c-kroger' };
    await assert.rejects(ds.saveParticipantResponses({ ...fields, responses: [answer('q-open-feedback', 'x'.repeat(1001))] }), { code: 'answer-too-long' });
    assert.equal(fake.lists.get('responses').length, 0);
    // The store never lets one through: a longer text is cut to the limit before it is kept.
    const { store } = testStore();
    await store.restore(visitOf(track), null);
    store.record(visitOf(track), 'sec-open-feedback', answer('q-open-feedback', 'y'.repeat(5000)));
    await store.flush(visitOf(track), 'sec-open-feedback');
    assert.equal(JSON.parse(fake.item('responses', track.id).ResponsesJson)[0].answer.length, 1000);
  });

  it('the largest realistic record fits the column with room to spare', async () => {
    // Far beyond any planned event: 40 questions, of which 5 are open text filled to the limit with
    // the worst possible characters, 10 are six-way rankings and 25 are choices, all with UUID ids.
    const responses = [];
    for (let index = 0; index < 5; index += 1) responses.push({ questionId: uuid(), answer: worstText, firstAnswer: worstText, attempts: 1, correct: null, answeredAt: at });
    for (let index = 0; index < 10; index += 1) {
      const ranking = Array.from({ length: 6 }, uuid);
      responses.push({ questionId: uuid(), answer: ranking, firstAnswer: ranking, attempts: 1, correct: null, answeredAt: at });
    }
    for (let index = 0; index < 25; index += 1) responses.push({ questionId: uuid(), answer: uuid(), firstAnswer: uuid(), attempts: 2, correct: false, answeredAt: at });
    const size = JSON.stringify(responses).length;
    assert.ok(size < ds.MAX_RESPONSES_JSON, `${size} characters; the adapter refuses more than ${ds.MAX_RESPONSES_JSON}`);
    assert.ok(ds.MAX_RESPONSES_JSON < 63_999, 'and the adapter stops short of what a SharePoint multi-line plain-text column holds');
    measured.push(['characters in the largest realistic record (limit 60,000; column 63,999)', size, null]);

    const { fake, session } = await liveSharePoint();
    await ds.saveParticipantResponses({ trackId: 'track-big', sessionId: session.id, clientId: 'c-kroger', responses });
    assert.equal(fake.item('responses', 'track-big').ResponsesJson.length, size);
    assert.equal((await ds.getParticipantResponses('track-big')).responses.length, 40);

    // The seeded clients themselves are tiny by comparison.
    const pack = samplePack();
    const kroger = pack.questions.map((question) => ({ questionId: question.id, answer: question.optionIds[0], firstAnswer: question.optionIds[1], attempts: 2, correct: false, answeredAt: at }));
    assert.ok(JSON.stringify(kroger).length < 3000);
  });

  it('a record that would not fit is refused whole, with a reason, instead of being cut off', async () => {
    const { fake, session } = await liveSharePoint();
    const responses = Array.from({ length: 16 }, () => ({ questionId: uuid(), answer: worstText, firstAnswer: worstText, attempts: 1, correct: null, answeredAt: at }));
    await assert.rejects(ds.saveParticipantResponses({ trackId: 'track-huge', sessionId: session.id, clientId: 'c-kroger', responses }), { code: 'responses-too-large' });
    assert.equal(fake.count({ method: 'POST', list: 'responses' }), 0);
  });
});

// ---- The pager rule the storage relies on ----------------------------------------------------------

describe('a stored record alone says whether its question is settled', () => {
  it('for every sequence of picks, isRecordSettled(record) agrees with the pager', () => {
    assert.equal(MAX_WRONG_TRIES, 2, 'isRecordSettled depends on this; revisit it if the number of tries changes');
    const question = { id: 'q', prompt: '', type: 'single-select', options: ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id, correct: id === 'b' })) };
    let checked = 0;
    const walk = (state) => {
      for (const option of question.options) {
        const next = chooseGraded(question, state, option.id);
        const record = gradedRecord(question, next);
        const resolved = next.phase === 'correct' || next.phase === 'revealed';
        assert.equal(isRecordSettled(record), resolved, JSON.stringify(record));
        assert.deepEqual(gradedStateFromRecord(question, record), next, 'and the record rebuilds the state it came from');
        checked += 1;
        if (!resolved) walk(retryGraded(next));
      }
    };
    walk(startGraded());
    assert.equal(checked, 4 + 3 * 4);
    assert.equal(isRecordSettled({ correct: null, attempts: 1 }), true, 'an ungraded answer is always final');
  });
});

// ---- Source guards -------------------------------------------------------------------------------

describe('the boundaries this phase relies on', () => {
  const source = (...parts) => readFile(path.join(ROOT, ...parts), 'utf8');
  async function sourceFiles(dir) {
    const found = [];
    for (const entry of await readdir(path.join(ROOT, dir), { withFileTypes: true })) {
      const relative = path.join(dir, entry.name);
      if (entry.isDirectory()) found.push(...await sourceFiles(relative));
      else if (/\.(svelte|ts|js)$/.test(entry.name)) found.push(relative);
    }
    return found;
  }

  // Everything migration/src/lib/data/dataService.js exports. Until Phase 10c-1 the legacy app was built from the same file, so nothing could be taken
  // out of it and this test held that it only grew. The legacy app left the branch, that rule went with it, and so did the 16 exports that
  // only the legacy pages, or nothing, called (GONE, the first three lines). Phase 10c-2a took out the seven that only tests called;
  // setCurrentTrack, which set a value only one of those seven read; and restartClientTrack, which cleared a session's shared answer
  // item and so had nothing left to do that its one caller, restartParticipantTrack, does not do; and getTheme and updateTheme, with the
  // ThemeConfig list (the last line). Phase 10j added one, prepareWrites (what the participant page's writes will ask for, fetched ahead).
  // The list is pinned whole, so an export cannot appear or disappear without this test being edited on purpose: all of this file is in the
  // participant page.
  const EXPORTS = [
    // (Prompt 23: an Art of the Possible row's fields, and a guest's picture.)
    'matrixRowFields', 'removeGuestPicture', 'uploadGuestPicture',
    'COPY_SEPARATOR', 'MAX_ANSWER_TEXT', 'MAX_RESPONSES_JSON', 'activateClient', 'addAdminUser', 'addGuests',
    'beginVisit', 'checkSession', 'checkSignedIn', 'checkSharePointLists', 'checkSharePointSchema', 'configure', 'copyActivities',
    'copyIdFor', 'copyTitle', 'createClient', 'createOption', 'createQuestion', 'createSection', 'createSession', 'createVisitor', 'deleteActivity', 'deleteByKey',
    'deleteClient', 'deleteOption', 'deleteParticipantResponses', 'deleteQuestion', 'deleteSession', 'duplicateActivity',
    'endSession', 'findOpenSession', 'getAppSettings', 'getClient', 'getClientActivities', 'getClientTrack', 'getCurrentUser', 'getLanUrls',
    'getLiveExperience', 'getOption', 'getParticipantResponses', 'getQrToken', 'getQuestion', 'getSection', 'getSectionContent',
    'getSectionQuestions', 'getSession', 'getSessionActivities', 'getVisitor',
    'guestNameKey', 'isSharePointMode', 'isUnreachable', 'lastAnswerAt', 'listAdminUsers', 'listClientSections',
    'listClientTracks', 'listClients', 'listItemKeys', 'listOptions', 'listQrTokens', 'listQuestions', 'listSections', 'listSessionParticipants', 'listSessions',
    'mergeAnswerRecords', 'noteTrackResumed', 'onSessionChange', 'openQrScan', 'planCopy', 'prepareWrites', 'probeSharePointRead',
    'provisionGuestCodes', 'provisionQrToken', 'qrTokenFromSearch', 'qrTokenStatus', 'qrUrl', 'readActivityContent', 'readLists', 'readLiveFeed',
    'readParticipantWatch', 'readSessionResponses', 'readSessionResponsesChecked', 'recordParticipantVisit', 'recordUserVisit', 'removeClientAsset',
    'removeEmptyVisit', 'reopenSession', 'requireConfiguration', 'responseOwner', 'restartParticipantTrack',
    'resumeClientTrack', 'runPaced', 'runParticipantSelfTest', 'saveParticipantResponses', 'sendToSharePoint', 'sessionEvidence', 'sessionIdFor',
    'setSessionParticipationMode', 'setSessionRenewer', 'setVisitorEnabled', 'sharePointListTitles', 'skipColumnChecks', 'slugify', 'updateAppSettings', 'updateClient', 'updateClientWith', 'updateOption',
    'updateQrToken', 'updateQuestion', 'updateSection', 'updateSession', 'updateVisitor', 'uploadClientAsset', 'writesSent',
    // (Prompt 21: roles and access.)
    'addAccessRecord', 'listAccessRecords', 'readAccessRows', 'readSignedInPerson', 'setAccessGuard',
    // (Prompt 72: the server's clock, from the Date header of the answers a page already gets.)
    'serverNow',
    // (Prompt 21, Phase 2: the people screens' three, lib/data/access-people.js.)
    'removeAccessRecord', 'searchDirectory', 'updateAccessRecord',
    // (Prompt 21, Phase 3: sessions planned ahead, lib/data/planning.js.)
    'planSession', 'updateSessionPlan', 'goLive', 'stopLive', 'listLiveSessions', 'liveLimit',
    // (Prompt 21, Phase 5: the sessions' summaries, lib/data/summaries.js.)
    'readSessionSummaries', 'saveSessionSummary',
    // (Prompt 54: the brand templates, a picture's bytes to copy, and a client's look applied; lib/data/templates.js.)
    'applyClientLook', 'createBrandTemplate', 'deleteBrandTemplate', 'listBrandTemplates', 'readPictureBytes', 'updateBrandTemplate',
    // (Prompt 70: one email through the site's own SharePoint Server SendEmail; lib/data/mail.js.)
  ].sort();
  // The seven that no page called, and which tests of the pages used as set-up or as a reference until those tests were given the calls the
  // pages use (DROPS-10C2A.md, part 3, in git history at 7347c72).
  const SEVEN = ['claimQrToken', 'getSessionResponses', 'getSessionResults', 'joinSession', 'listUserVisitLogs', 'listVisitorRoster', 'saveResponse'];
  const GONE = [
    'assignActivitiesToClient', 'assignUnownedSections', 'createAdminUser', 'createQrToken', 'deleteAdminUser', 'deleteQrToken', 'deleteSection',
    'deleteVisitor', 'getActiveSessionContext', 'getAdminUser', 'getCurrentTrack', 'requestCount', 'saveResponses', 'setActiveSession',
    'updateAdminUser', 'uploadClientLogo',
    ...SEVEN, 'setCurrentTrack', 'restartClientTrack', 'getTheme', 'updateTheme',
    // Phase 10c-2b: the added columns, with their types in words, are pms-schema-meta.js's (Setup's); the data layer knows no type's words.
    'addedSharePointColumns',
    // Phase 10c-2b, G: no page called it (Results removes an empty visit with removeEmptyVisit, which never touches a QR code).
    'deleteClientTrack',
    // Phase 10c-3, E: Setup's alone, now migration/src/lib/setup/setup-import.js (and it brings no admins).
    'importSharePointSeed',
  ];

  it('dataService exports exactly what is listed here; what only the legacy pages, only tests, or nothing called is gone', () => {
    assert.deepEqual(Object.keys(ds).sort(), [...EXPORTS].sort());
    // (Phase 10c-3: sendToSharePoint, the Setup page's one way to write to the site itself, for lib/setup/provision.js, and addAdminUser came; the seed-file
    // import, Setup's alone, went to migration/src/lib/setup/setup-import.js. Still 103. Phase 10j: prepareWrites, 104. Phase 15: updateClientWith, 105. Phase 16: listItemKeys and deleteByKey, for
    // lib/admin/session-delete.js, 107. Prompt 19: the page's SharePoint sign-in (lib/data/session-calls.js), setSessionRenewer, onSessionChange,
    // sessionEvidence, lastAnswerAt and checkSession, 112. Prompt 21: setAccessGuard and lib/data/access-reads.js's four, 117; Phase 2: three of lib/data/access-people.js, 120; Phase 3: planSession and startSession, lib/data/planning.js, 122; Phase 5: readSessionSummaries and saveSessionSummary, lib/data/summaries.js, 124. Prompt 49: updateSessionPlan, lib/data/planning.js, 131.)
    assert.equal(EXPORTS.length, 139); // (Prompt 72, Phase 2: goLive, stopLive, listLiveSessions, liveLimit in; activateSession, startSession out. Prompt 70's sendEmail is the staff door's, lib/data/staffService.js, not this page's; 130 until Prompt 54, its six of lib/data/templates.js; 124 until Prompt 23; 127 until Prompt 26; 131 until Prompt 52, Phase 3, when addSectionsToLiveSession left: nothing joins a session's activities by itself)
    assert.equal(GONE.length, 30);
    for (const name of GONE) assert.ok(!(name in ds), `${name} is back`);
  });

  it('nothing calls the seven exports that only tests had kept: no page, no shared module, no test and no helper', async () => {
    // (A call on the data service, under any of the names a file gives it. The admin's own getSessionResults is lib/admin/adminData.ts's, a
    // different function, and is called without a prefix.)
    const called = new RegExp(`\\b(?:dataService|api|ds|service|page|device)\\.(?:${SEVEN.join('|')})\\(`);
    const callers = [];
    for (const file of [...await sourceFiles(path.join('migration', 'src')), ...await sourceFiles('scripts')]) {
      const code = (await source(file)).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (called.test(code)) callers.push(file.split(path.sep).join('/'));
    }
    assert.deepEqual(callers, []);
    // (Written in two pieces, so that this file is not itself a caller.)
    assert.match(['ds', 'joinSession('].join('.'), called, 'the pattern does find a call');
    assert.doesNotMatch('getSessionResults(', called, 'and not the admin\'s own function of that name');
  });

  it('answers are saved through participantData and nowhere else in the Svelte app', async () => {
    const offenders = [];
    for (const file of await sourceFiles('migration/src')) {
      const text = (await source(file)).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      const name = file.split(path.sep).join('/');
      const isDoor = name.endsWith('lib/participant/participantData.ts');
      const isStore = name.endsWith('lib/participant/answer-store.js');
      // The boot sequence reads the visit's item (alongside its other reads) and hands it to participantData; it never writes.
      const isBoot = name.endsWith('lib/participant/boot.js');
      // The data layer is where the saves go (it was in public/js, outside this check, until Phase 14).
      if (name.includes('lib/data/')) continue;
      if (!isDoor && /from ['"][^'"]*answer-store(\.js)?['"]/.test(text)) offenders.push(`${name} imports the answer store`);
      if (!isDoor && !isStore && /\b(saveParticipantResponses|saveResponses?)\b/.test(text)) offenders.push(`${name} writes answers itself`);
      if (!isDoor && !isStore && !isBoot && /\bgetParticipantResponses\b/.test(text)) offenders.push(`${name} reads answers itself`);
      // The older reader sees the session's shared item only; every reader of results uses readSessionResponses.
      if (/\bgetSessionResponses\b/.test(text)) offenders.push(`${name} uses the older reader`);
    }
    assert.deepEqual(offenders, []);
    // Since Phase 9b the admin reads answers through readSessionResponsesChecked(): readSessionResponses() that names a damaged item instead of stopping.
    assert.match(await source('migration/src/lib/admin/adminData.ts'), /dataService\.readSessionResponsesChecked/);
    assert.match(await source('migration/src/lib/results/session-results.js'), /\.readSessionResponsesChecked/);
    assert.match(await source('migration/src/lib/admin/adminData.ts'), /dataService\.restartParticipantTrack/);
  });

  it('only the boot sequence decides what is read before the first screen, and nothing keeps data between page loads', async () => {
    const importers = [];
    for (const file of await sourceFiles('migration/src')) {
      if (/from ['"][^'"]*\/boot(\.js)?['"]/.test(await source(file))) importers.push(file.split(path.sep).join('/'));
    }
    assert.deepEqual(importers, ['migration/src/App.svelte']);
    // No data cache. Browser storage holds only: answers not saved yet, this tab's visit-log id and
    // "already logged" mark, and the sound choice. No client, session, activity or theme is kept.
    const users = [];
    const keys = new Set();
    for (const file of await sourceFiles('migration/src')) {
      const text = await source(file);
      if (/\b(?:local|session)Storage\b/.test(text)) users.push(file.split(path.sep).join('/'));
      for (const match of text.matchAll(/['"`]((?:cec-[a-z-]+:)|(?:pms\.[a-z]+))/g)) keys.add(match[1]);
    }
    // Phase 15: lib/motion/motion.ts keeps, for this tab's session only, how much this device may move (`pms.motion`, the governor's step and
    // `?motion=off`): a fact about the device, like the sound choice, never a client, a session, an activity or a theme.
    // Prompt 32: the admin page's welcome strip (admin/WelcomeStrip.svelte) keeps, in this browser, that its person has seen the welcome for their
    // roles as they are (`pms.welcome.` and a hash of who they are, holding a hash of the roles): never a client, a session, an answer or a name.
    // Prompt 38: the admin page's smart defaults (lib/admin/admin-defaults.js) keep, in this browser, a person's last choices on forms (a session's start
    // time, the QR sheet's paper and cards to a page) under `pms.prefs.` and a hash of who they are: never a client, a session, an answer or a name.
    // Prompt 47: through the same smart defaults, Today keeps the ids of the client and session the person last chose (`todayPick`), so the
    // fields open on them: two ids, as the address #today?session=<id> holds one; never a client's or a session's data, an answer or a name.
    assert.deepEqual(users.sort(), ['migration/src/App.svelte', 'migration/src/admin/WelcomeStrip.svelte', 'migration/src/lib/admin/admin-defaults.js', 'migration/src/lib/effects/effects.ts', 'migration/src/lib/motion/motion.ts', 'migration/src/lib/participant/answer-store.js', 'migration/src/lib/participant/participantData.ts', 'migration/src/lib/participant/session.svelte.ts']);
    // Phase 20: lib/participant/participantData.ts keeps, for this tab only, the card picked on a confidence check screen and not yet confirmed
    // (`cec-check-pick:`), so a reload shows it picked: an answer not given yet, like the answers not saved yet, never a client or a session.
    // Prompt 23: the same two, for this tab only: the ratings of an Art of the Possible question not sent yet (`cec-matrix:`), and the address of a guest's own picture (`cec-guest-picture:`), so a reload keeps them.
    assert.deepEqual([...keys].sort(), ['cec-answers:', 'cec-check-pick:', 'cec-guest-picture:', 'cec-matrix:', 'cec-visit-id:', 'cec-visit-logged:', 'pms.motion', 'pms.prefs', 'pms.sound', 'pms.welcome']);
    for (const file of ['participant/boot.js', 'participant/experience.svelte.ts', 'brand/client-theme.js']) {
      assert.doesNotMatch(await source('migration/src/lib', file), /Storage\b|indexedDB|caches\./, `${file} keeps nothing`);
    }
  });

  it('the finale offers Start over to testers only', async () => {
    const finale = await source('migration/src/routes/ThankYou.svelte');
    assert.match(finale, /\{#if debug( && !preview)?\}<PillButton[^>]*onclick=\{startOver\}>Start over<\/PillButton>\{\/if\}/);
    assert.match(finale, /get\('debug'\) === '1'/);
  });
});

