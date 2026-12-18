// The admin Today suite, part 2: what Today, Clients and the schema check send to the mocked SharePoint REST, and how many requests
// (Prompt 51, Phase F: moved unchanged out of scripts/test-admin-today.js, which runs it).
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import * as ds from '../../migration/src/lib/data/dataService.js';
import { evaluateReadiness, goLive, loadReadinessInputs, loadToday, makeSessionLive, pollToday } from '../../migration/src/lib/admin/admin-today.js';
import {
  clientUsage, createClientRecord, isClientLive, recentCodes, setClientStatus, updateClientRecord,
} from '../../migration/src/lib/admin/admin-clients.js';
import { schemaSpecs } from '../../migration/src/lib/setup/setup-checks.js';
import { samplePack } from '../../migration/src/lib/setup/sample-clients.js';
import { seedPack } from '../../migration/src/lib/setup/seed.js';
import { heldLive } from '../../migration/src/lib/admin/today-sessions.js';
import { TITLE, createSharePointFake, plainTitles } from '../sharepoint-fake.js';
import {
  realFetch, DAY, measured, shape, freshPage, site, EARLIER, usageScene, usageFromWholeLists, usageIds, addressesOf, wholeListReads, client,
  goodInput,
} from './fixtures.js';

// ---- Requests: SharePoint (mocked) ----------------------------------------------------------------

describe('on SharePoint (mocked)', () => {
  after(() => { globalThis.fetch = realFetch; });

  it('Today loads in 4 requests: the write token and three batches, whether or not anything is live', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    const idle = await loadToday(page, { date: DAY });
    assert.deepEqual(fake.requests.map(shape), [
      'POST /contextinfo',
      'POST /$batch [clients, sessions, sections, questions, options, tracks, qrtokens, appsettings, visitorroster, uservisitlogs, adminusers, responses, users, roleassignments, auditlog, sessionsummary, brandtemplates, mailoutbox]', // (mailoutbox: Prompt 69, schema 13)
      'POST /$batch [appsettings, clients, sessions, sections]',
      'POST /$batch [questions, options]',
    ], 'the lists beside the column check, then the picked client\'s questions and options');
    assert.deepEqual(heldLive(idle.sessions), [], 'nothing is live');
    assert.equal(idle.pickedClientId, 'c-dominos', 'the first active client by name');
    assert.ok(idle.schema.report.every((entry) => entry.ready), 'the mocked site has every column');
    measured.push(['Today load, nothing live', fake.requests.length, 6]);

    await ds.activateClient('c-kroger', DAY);
    const other = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    const live = await loadToday(other, { date: DAY });
    assert.equal(fake.requests.length, 4);
    assert.equal(fake.requests.at(-1).parts.map((part) => part.list).join(), 'questions,options,tracks', "the live sessions' tracks ride in the same batch");
    // (Prompt 72: `status.live` and `participants` were the one live session's; every live session is on its own row with its own count.)
    assert.deepEqual(heldLive(live.sessions).map((row) => row.clientId), ['c-kroger']);
    assert.equal(live.pickedClientId, 'c-kroger', 'the live client is picked');
    assert.deepEqual(live.counts, {});
    assert.equal(live.questions.length, 6, "the sample Kroger's two live activities' questions");
    measured.push(['Today load, a client live', fake.requests.length, 6]);
  });

  it('changing the picker costs one request; a date that needs no roster costs none', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    const state = await loadToday(page, { date: DAY });
    fake.reset();
    const client = state.clients.find((entry) => entry.id === 'c-kroger');
    const inputs = await loadReadinessInputs(page, { client, date: DAY, sections: state.sections, sessions: state.sessions });
    assert.deepEqual(fake.requests.map(shape), ['POST /$batch [questions, options]']);
    assert.equal(inputs.questions.length, 6);
    measured.push(['Picking another client', fake.requests.length, '']);
  });

  it('Prompt 47: the load picks a session (choose) and reads its readiness in the same round: the same requests as picking by date', async () => {
    const fake = await site();
    const { session } = await ds.activateClient('c-kroger', DAY);
    const before = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    await loadToday(before, { clientId: 'c-kroger', date: DAY });
    const byDate = fake.requests.map(shape);
    const page = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    let seen = null;
    const state = await loadToday(page, { choose: (held) => { seen = held; return { clientId: 'c-kroger', sessionId: session.id }; } });
    assert.deepEqual(fake.requests.map(shape), byDate, 'no request more, none other');
    assert.ok(seen.clients.length > 0 && heldLive(seen.sessions).some((entry) => entry.id === session.id), 'choose sees the clients and the sessions, the live one marked on its own row');
    assert.equal(state.pickedClientId, 'c-kroger');
    assert.equal(state.pickedSessionId, session.id);
    assert.equal(state.target?.id, session.id, 'readiness is the chosen session\'s');
    const none = await loadToday(await freshPage({ sharePoint: fake.settings }), { choose: () => ({ clientId: 'c-kroger', sessionId: '' }) });
    assert.equal(none.target, null, 'no session chosen: no session for readiness, whatever today holds');
    assert.equal(none.pickedSessionId, '');
  });

  // (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once. Until then a poll read the settings item's pointer, the one
  // live session and its tracks, and a second request when the pointer moved. Now it is the sessions marked live and the tracks of those the
  // page knows: ONE request always; when the set changed the screen loads again, which the load's own test counts.)
  it('a poll is ONE request, with one session live and with two: never a request per session, never the whole page again', async () => {
    const fake = await site();
    await ds.activateClient('c-kroger', DAY);
    const page = await freshPage({ sharePoint: fake.settings });
    const state = await loadToday(page, { date: DAY });
    const known = () => ({ liveIds: heldLive(state.sessions).map((row) => row.id) });
    fake.reset();
    let next = await pollToday(page, known());
    assert.deepEqual(fake.requests.map(shape), ['POST /$batch [sessions, tracks]']);
    assert.deepEqual(next.sessions.map((row) => row.clientId), ['c-kroger']);
    assert.equal(next.changed, false);
    measured.push(['Poll, nothing changed', fake.requests.length, 2]);
    // A participant joins; the next poll counts them.
    await ds.beginVisit(crypto.randomUUID(), `kroger-${DAY}`, 'c-kroger');
    fake.reset();
    next = await pollToday(page, known());
    assert.equal(next.counts[`kroger-${DAY}`], 1);
    assert.equal(fake.requests.length, 1);

    // Another admin goes live with another client: both are live, and the poll says the set changed, still in one request.
    await ds.activateClient('c-dominos', DAY);
    fake.reset();
    next = await pollToday(page, known());
    assert.deepEqual(fake.requests.map(shape), ['POST /$batch [sessions, tracks]']);
    assert.equal(next.changed, true);
    assert.deepEqual(next.sessions.map((row) => row.clientId).sort(), ['c-dominos', 'c-kroger']);
    measured.push(['Poll, something else became live', fake.requests.length, 2]);

    // Nothing live at all: one small read (a page that has sent nothing yet fetches its write token for it, once).
    const empty = createSharePointFake();
    empty.install();
    const bare = await freshPage({ sharePoint: empty.settings });
    empty.reset();
    const quiet = await pollToday(bare, { liveIds: [] });
    assert.deepEqual(empty.requests.filter((entry) => !entry.path.endsWith('/contextinfo')).map(shape), ['GET sessions']);
    assert.deepEqual([quiet.sessions, quiet.changed], [[], false]);
  });

  it('Go live is activateClient: the session\'s own row says it is live, and nothing is read back or written to AppSettings (Prompt 72)', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await loadToday(page, { date: DAY });
    fake.reset();
    const first = await goLive(page, { clientId: 'c-kroger', date: DAY });
    assert.equal(first.verified, true);
    assert.equal(first.session.isLive, true);
    // (Prompt 72, the owner's decision of 18 Dec 2026: many sessions are live at once. Until then the last request read AppSettings back, to
    // prove the one pointer named this session. There is no pointer: the answer of the session's own conditional write is the proof.)
    assert.deepEqual([fake.requests.at(-1).method, fake.requests.at(-1).list], ['MERGE', 'sessions'], 'the last request is the write of the session\'s row');
    assert.equal(fake.item('sessions', `kroger-${DAY}`).IsLive, true);
    const writes = fake.requests.filter((entry) => entry.method !== 'GET' && entry.path !== '/_api/contextinfo' && !entry.path.endsWith('/contextinfo'));
    // (Since Phase 10c-2b the AppSettings item is there before the first Go live: Setup makes it with the lists' version. Go live updates it.)
    // (Prompt 52, Phase 3, the owner's decision 3: the day's new session takes its own copy of the client's template. Until then: a session and the
    // AppSettings item, nothing else. Now: the session, which lists nothing yet; one batch that reads the template's questions and options; a row for
    // each option, question and activity of the template; the session's list of the copies; then, since Prompt 72, the session's row again, live,
    // where the AppSettings item was written until then.)
    const template = fake.lists.get('sections').filter((row) => row.ClientId === 'c-kroger' && !row.SessionId);
    const questionIds = template.flatMap((row) => JSON.parse(row.QuestionIds));
    const optionCount = fake.lists.get('questions').filter((row) => questionIds.includes(row.AppId)).flatMap((row) => JSON.parse(row.OptionIds)).length;
    const shapes = writes.map(shape);
    assert.deepEqual([shapes[0], shapes[1], ...shapes.slice(-2)], ['POST sessions', 'POST /$batch [questions, options]', 'MERGE sessions', 'MERGE sessions']);
    const copies = shapes.slice(2, -2);
    assert.deepEqual([...new Set(copies)].sort(), ['POST options', 'POST questions', 'POST sections']);
    assert.deepEqual(['options', 'questions', 'sections'].map((list) => copies.filter((each) => each === `POST ${list}`).length), [optionCount, questionIds.length, template.length], 'one row for each row of the template, and nothing else is written');
    assert.ok(template.length >= 2 && questionIds.length >= 2, 'Kroger has a template to copy');
    assert.equal(writes.filter((entry) => entry.list === 'appsettings').length, 0, 'Go live writes nothing to AppSettings');
    measured.push(['Go live, first of the day (new session with its copy of the template, then its row made live)', fake.requests.length, `${copies.length} of them the copy's rows`]);

    fake.reset();
    await goLive(page, { clientId: 'c-dominos', date: DAY });
    assert.deepEqual([fake.item('sessions', `dominos-${DAY}`).IsLive, fake.item('sessions', `kroger-${DAY}`).IsLive], [true, true], 'the second client is live beside the first, which is as it was');
    measured.push(['Go live, a second client beside the first (new session)', fake.requests.length, '']);

    fake.reset();
    const again = await goLive(page, { clientId: 'c-dominos', date: DAY });
    assert.equal(again.verified, true);
    assert.equal(fake.requests.filter((entry) => entry.method === 'POST' && entry.list === 'sessions').length, 0, 'pressing it again creates nothing');
    measured.push(['Go live, the same client and date again', fake.requests.length, '']);
  });

  it('a double click and a second admin end with one session, live once, and one AppSettings item', async () => {
    const fake = await site();
    const one = await freshPage({ sharePoint: fake.settings });
    const two = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    // The same page twice (a double click) shares the first call's answer; the other page is a second admin.
    const results = await Promise.all([goLive(one, { clientId: 'c-kroger', date: DAY }), goLive(one, { clientId: 'c-kroger', date: DAY }), goLive(two, { clientId: 'c-kroger', date: DAY })]);
    assert.ok(results.every((result) => result.verified), 'all three end with the session live');
    assert.equal(fake.lists.get('sessions').filter((row) => row.AppId === `kroger-${DAY}`).length, 1);
    assert.equal(fake.lists.get('appsettings').length, 1);
    assert.equal(fake.item('sessions', `kroger-${DAY}`).IsLive, true);
    assert.equal(fake.lists.get('sessions').filter((row) => row.IsLive === true).length, 1);
    // The double click on one page was one run, not two: that page made one set of requests.
    assert.equal(results[0], results[1]);
  });

  // (Prompt 72, the owner's decision of 18 Dec 2026. This test was "read-back notices when another admin switched it a moment later": with one
  // pointer, the second admin's Go live took the first one's place and the page said so. Nothing is replaced now: both are live.)
  it('another admin going live with another client a moment later takes nothing away: both sessions are live', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    fake.hooks.beforeMerge = null;
    const stand = { ...page, activateClient: async (...args) => {
      const result = await page.activateClient(...args);
      await ds.activateClient('c-dominos', DAY);
      return result;
    } };
    const result = await goLive(stand, { clientId: 'c-kroger', date: DAY });
    assert.equal(result.verified, true);
    assert.equal(result.session.id, `kroger-${DAY}`);
    assert.deepEqual((await ds.listLiveSessions()).map((session) => session.id).sort(), [`dominos-${DAY}`, `kroger-${DAY}`]);
  });

  it('refuses an archived client, and a session that has ended', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await ds.updateClient('c-dominos', { status: 'archived' });
    await assert.rejects(goLive(page, { clientId: 'c-dominos', date: DAY }), { code: 'client-archived' });
    await ds.activateClient('c-kroger', DAY);
    await ds.endSession(`kroger-${DAY}`);
    await assert.rejects(goLive(page, { clientId: 'c-kroger', date: DAY }), { code: 'session-ended' });
  });

  // (Prompt 72: it "retired the codes of the one it replaced" until the owner's decision of 18 Dec 2026; it replaces nothing now.)
  it('makes an existing session live whatever its id, by its own row, and leaves the other live session and its codes as they were', async () => {
    const fake = await site();
    await ds.createSession({ id: 's-legacy', clientId: 'c-dominos', date: '2026-09-18', sectionIds: [], status: 'in-progress' });
    const { session } = await ds.activateClient('c-kroger', DAY);
    const code = await ds.provisionQrToken('c-kroger', session.id);
    const page = await freshPage({ sharePoint: fake.settings });
    const result = await makeSessionLive(page, 's-legacy');
    assert.equal(result.verified, true);
    assert.deepEqual([fake.item('sessions', 's-legacy').IsLive, fake.item('sessions', session.id).IsLive], [true, true]);
    assert.equal(fake.item('qrtokens', code.id).Used, false, "Kroger's unscanned code still works");
    const live = await ds.getLiveExperience({ sessionId: 's-legacy' });
    assert.equal(live.status, 'live', 'the participant page sees it as live by its own link');
    assert.equal(live.client.id, 'c-dominos');
    assert.equal((await ds.getLiveExperience()).reason, 'several-live', 'and the plain link opens neither of two');
    await assert.rejects(makeSessionLive(page, 's-nobody'), { code: 'session-missing' });
  });

  it('readLists answers like queryItems, batches reads, and falls back to plain reads where $batch is refused', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    const queries = [{ list: 'sections', where: { clientId: 'c-kroger' } }, { list: 'clients', where: { id: ['c-dominos', 'c-kroger'] } }, { list: 'tracks', where: { sessionId: [] } }, { list: 'sessions' }];
    fake.reset();
    const [sections, clients, none, sessions] = await page.readLists(queries);
    assert.deepEqual(fake.requests.map(shape), ['POST /contextinfo', 'POST /$batch [sections, clients, sessions]'], 'an empty filter sends nothing');
    assert.deepEqual(sections.map((entry) => entry.id).sort(), (await ds.listClientSections('c-kroger')).map((entry) => entry.id).sort());
    assert.deepEqual(clients.map((entry) => entry.id).sort(), ['c-dominos', 'c-kroger']);
    assert.deepEqual([none, sessions], [[], []]);
    await assert.rejects(page.readLists([{ list: 'responses' }]), /Unsupported list/);
    await assert.rejects(page.readLists([{ list: 'sections', where: { nonsense: 'x' } }]), /Unsupported filter/);

    // A site that refuses $batch costs requests, never an answer.
    const plain = await freshPage({ sharePoint: fake.settings });
    fake.failNext({ status: 400, when: (entry) => entry.path.endsWith('/$batch'), times: 5 });
    fake.reset();
    const [again] = await plain.readLists(queries.slice(0, 2));
    assert.deepEqual(again.map((entry) => entry.id).sort(), sections.map((entry) => entry.id).sort());
    assert.ok(fake.requests.some((entry) => entry.list === 'sections'), 'the same reads, one by one');
    fake.clearFaults();
  });

  it('a read longer than one page follows the next link, batched or not', async () => {
    const fake = await site();
    for (let index = 0; index < 230; index += 1) await ds.createSection({ id: `bulk-${index}`, title: `Bulk ${index}`, order: 100 + index, enabled: false, industryTags: [], questionIds: [], clientId: 'c-kroger' });
    const page = await freshPage({ sharePoint: fake.settings });
    const [sections, clients] = await page.readLists([{ list: 'sections' }, { list: 'clients' }]);
    assert.equal(sections.length, (await ds.listSections()).length, 'every section came back, across the page boundary');
    assert.ok(sections.length > 230);
    assert.equal(clients.length, 2);
  });

  it('the schema check can read every list\'s columns in one batch, and reports the same thing either way', async () => {
    const without = ['clients.Slug', 'sections.ClientId', 'uservisitlogs'];
    const fake = createSharePointFake({ without });
    fake.install();
    const page = await freshPage({ sharePoint: fake.settings });
    fake.reset();
    const batched = await page.checkSharePointSchema({ batch: true });
    assert.deepEqual(fake.requests.map(shape).filter((entry) => !/contextinfo/.test(entry)), [
      'POST /$batch [clients, sessions, sections, questions, options, tracks, qrtokens, appsettings, visitorroster, uservisitlogs, adminusers, responses, users, roleassignments, auditlog, sessionsummary, brandtemplates, mailoutbox]', // (mailoutbox: Prompt 69, schema 13)
      'GET uservisitlogs', // the one list that is missing: its part failed, so it is asked for alone to learn why
    ], 'one request carries every list\'s columns');
    fake.reset();
    const plain = await page.checkSharePointSchema();
    assert.ok(fake.requests.length >= 12, 'one read per list without the batch');
    assert.deepEqual(batched, plain);
    assert.deepEqual(plainTitles(batched).flatMap((entry) => entry.problems.map((problem) => `${entry.list}.${problem.column ?? '(list)'}`)).sort(), [`${TITLE.clients}.Slug`, `${TITLE.sections}.ClientId`, `${TITLE.uservisitlogs}.(list)`].sort());
  });

  // ---- Phase 9b, DEP-1: "Please check by eye" ----------------------------------------------------------------------------
  // Until Phase 10c-2b Check Lists tested strictly only AppId, the JSON text columns and the 13 added columns, and listed the other original
  // columns' types and the indexes PROVISIONING.md asked for "by eye", as warnings that never changed a row's Ready. Schema v2 checks every
  // column strictly, in Setup (pms-schema-meta.js handed in) and on Today (the names file's kinds and indexes). These are the sites those
  // tests made, read the same number of times. Against the mocked REST only: whether the real tenant reports the same TypeAsString and
  // Indexed is a thing to see on the test site.
  describe('Phase 10c-2b: every column is checked strictly, by Setup and by Today', () => {
    const strictSite = async (change = () => {}, options = {}) => {
      const fake = createSharePointFake(options);
      change(fake);
      fake.install();
      return { fake, page: await freshPage({ sharePoint: fake.settings }) };
    };
    const field = (fake, list, column) => fake.fields.get(list).find((entry) => entry.InternalName === column);
    const problems = (report) => plainTitles(report).flatMap((entry) => entry.problems.map((problem) => `${entry.list}.${problem.column}: ${problem.problem}`));

    it('a site made from the schema has nothing to fix, by Setup\'s check or Today\'s', async () => {
      const { page } = await strictSite();
      const today = await page.checkSharePointSchema();
      assert.ok(today.every((entry) => entry.ready));
      const setup = await page.checkSharePointSchema({ specs: schemaSpecs });
      assert.deepEqual(setup.map((entry) => entry.list), today.map((entry) => entry.list));
      assert.ok(setup.every((entry) => entry.ready));
    });

    it('names a Yes/No made as text, a Choice where Yes/No is wanted, a date made as text, a single-line Prompt and the indexes that are missing', async () => {
      const { fake, page } = await strictSite((made) => {
        const set = (list, column, change) => Object.assign(made.fields.get(list).find((entry) => entry.InternalName === column), change);
        set('sections', 'Enabled', { TypeAsString: 'Text' });
        set('options', 'Correct', { TypeAsString: 'Choice', Choices: { results: ['Yes', 'No'] } });
        set('sessions', 'SessionDate', { TypeAsString: 'Text' });
        set('questions', 'Prompt', { TypeAsString: 'Text' });
        for (const [list, column] of [['tracks', 'SessionId'], ['options', 'QuestionId'], ['questions', 'SectionId'], ['responses', 'SessionId'], ['sessions', 'ClientId']]) set(list, column, { Indexed: false });
      });
      const report = await page.checkSharePointSchema({ specs: schemaSpecs });
      assert.deepEqual([...problems(report)].sort(), [
        `${TITLE.options}.Correct: Wrong type: it is Choice.`,
        `${TITLE.options}.QuestionId: Not indexed.`,
        `${TITLE.questions}.Prompt: Wrong type: it is Single line of text.`,
        `${TITLE.responses}.SessionId: Not indexed.`,
        `${TITLE.sections}.Enabled: Wrong type: it is Single line of text.`,
        `${TITLE.sessions}.ClientId: Not indexed.`,
        `${TITLE.sessions}.SessionDate: Wrong type: it is Single line of text.`,
        `${TITLE.tracks}.SessionId: Not indexed.`,
      ].sort(), 'Questions.SectionId is not indexed in schema v2: nothing filters on it');
      assert.equal(report.find((entry) => plainTitles(entry.list) === TITLE.sections).ready, false, 'a wrong type is no longer a warning');
      assert.equal(field(fake, 'sections', 'Enabled').TypeAsString, 'Text', 'and it only read: nothing was changed');
    });

    it('accepts a Number that SharePoint calls Integer and an extra index, and refuses a column of words made as a Choice', async () => {
      const { page } = await strictSite((made) => {
        const set = (list, column, change) => Object.assign(made.fields.get(list).find((entry) => entry.InternalName === column), change);
        set('tracks', 'JoinedVia', { TypeAsString: 'Choice' });
        set('sessions', 'ParticipationMode', { TypeAsString: 'Text' });
        set('sections', 'SortOrder', { TypeAsString: 'Integer' });
        set('tracks', 'ParticipantName', { Indexed: true });
      });
      assert.deepEqual(problems(await page.checkSharePointSchema({ specs: schemaSpecs })), [`${TITLE.tracks}.JoinedVia: Wrong type: it is Choice.`]);
    });

    it('a column called Order0, or SharePoint\'s own hidden Order, is not one of the app\'s: the order is SortOrder, and nothing is said of them', async () => {
      const { page } = await strictSite((made) => {
        made.fields.get('sections').push({ InternalName: 'Order0', TypeAsString: 'Number', Indexed: false, EnforceUniqueValues: false, RichText: false, AppendOnly: false, Required: false, ReadOnlyField: false });
        made.fields.get('questions').push({ InternalName: 'Order', TypeAsString: 'Number', Hidden: true, Indexed: false, EnforceUniqueValues: false, RichText: false, AppendOnly: false, Required: false, ReadOnlyField: false });
      });
      const report = await page.checkSharePointSchema({ specs: schemaSpecs });
      assert.ok(report.every((entry) => entry.ready));
      assert.deepEqual(problems(report), []);
    });

    it('a list that is missing is named; the batched read gives the same report as the plain one', async () => {
      const { fake, page } = await strictSite((made) => {
        Object.assign(made.fields.get('sections').find((entry) => entry.InternalName === 'Enabled'), { TypeAsString: 'Text' });
      }, { without: ['uservisitlogs'] });
      const plain = await page.checkSharePointSchema({ specs: schemaSpecs });
      assert.ok(plain.some((entry) => plainTitles(entry.list) === TITLE.uservisitlogs && !entry.ready));
      assert.deepEqual(problems(plain), [`${TITLE.sections}.Enabled: Wrong type: it is Single line of text.`, `${TITLE.uservisitlogs}.null: The list "${TITLE.uservisitlogs}" does not exist.`]);
      fake.reset();
      const batched = await page.checkSharePointSchema({ specs: schemaSpecs, batch: true });
      assert.deepEqual(problems(batched), problems(plain));
      assert.ok(fake.requests.filter((entry) => entry.parts).length >= 1, 'it still reads every list in one batch');
    });

    it('Today blocks on a type that is wrong, and only warns on a missing index', async () => {
      const fake = createSharePointFake();
      Object.assign(fake.fields.get('sections').find((entry) => entry.InternalName === 'Enabled'), { TypeAsString: 'Text' });
      Object.assign(fake.fields.get('tracks').find((entry) => entry.InternalName === 'SessionId'), { Indexed: false });
      fake.install();
      ds.configure({ sharePoint: fake.settings });
      await seedPack(ds, samplePack());
      const today = await loadToday(ds, { date: DAY });
      assert.deepEqual(problems(today.schema.report), [`${TITLE.sections}.Enabled: Wrong type: it is Single line of text.`, `${TITLE.tracks}.SessionId: Not indexed.`]);
      const rows = evaluateReadiness({ ...goodInput(), schema: today.schema });
      assert.equal(rows.find((row) => row.id === 'lists').level, 'blocker');
      assert.match(rows.find((row) => row.id === 'lists').detail, new RegExp(`${TITLE.sections}\\.Enabled: Wrong type`));
    });
  });

  // (Until Phase 10c-2b a test here counted the 13 columns added in Phase 4. There is no such thing as an added column in schema v2:
  // scripts/test-schema.js holds the schema file to the snapshot of the tables it replaced and to this phase's list of changes.)

  it('a new client is stored the way a seeded one is, and its slug cannot be taken twice', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    const form = { name: 'Beta Co', slug: 'beta-co', eventTitle: 'BETA CO TRIVIA NIGHT', eventSubtitle: '', welcomeLine: '' };
    const created = await createClientRecord(page, form);
    assert.equal(created.id, 'c-beta-co');
    const row = fake.item('clients', 'c-beta-co');
    assert.deepEqual([row.Slug, row.Status, row.ThemeVersion], ['beta-co', 'active', 1]);
    assert.equal(JSON.parse(row.ThemeJson).copy.eventTitle, 'BETA CO TRIVIA NIGHT');
    await assert.rejects(createClientRecord(page, form), { code: 'slug-taken' });
    // An edit bumps the version and leaves the slug alone while it is locked.
    const edited = await updateClientRecord(page, created, { ...form, name: 'Beta Company', slug: 'changed' }, { slugLocked: true });
    assert.equal(edited.slug, 'beta-co');
    assert.equal(fake.item('clients', 'c-beta-co').ThemeVersion, 2);
    assert.equal(JSON.parse(fake.item('clients', 'c-beta-co').ThemeJson).version, 2);
    const unlocked = await updateClientRecord(page, edited, { ...form, slug: 'beta-two' }, { slugLocked: false });
    assert.equal(unlocked.slug, 'beta-two');
  });

  it('a live client cannot be archived, a client that is not live can, and restoring works', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await ds.activateClient('c-kroger', DAY);
    assert.equal(await isClientLive(page, 'c-kroger'), true);
    assert.equal(await isClientLive(page, 'c-dominos'), false);
    await assert.rejects(setClientStatus(page, { id: 'c-kroger', name: 'Kroger' }, 'archived'), { code: 'client-live' });
    await setClientStatus(page, { id: 'c-dominos', name: "Domino's" }, 'archived');
    assert.equal(fake.item('clients', 'c-dominos').Status, 'archived');
    await setClientStatus(page, { id: 'c-dominos', name: "Domino's" }, 'active');
    assert.equal(fake.item('clients', 'c-dominos').Status, 'active');
    // An ended session no longer holds its client live.
    await ds.endSession(`kroger-${DAY}`);
    assert.equal(await isClientLive(page, 'c-kroger'), false);
    await setClientStatus(page, { id: 'c-kroger', name: 'Kroger' }, 'archived');
  });

  // Phase 10c-2a, F3. Deleting a client used to read EVERY session, EVERY visit and EVERY QR code there is (three whole lists, which
  // only grow) to find the few that are this client's, and showing a check-in code read every code there is to list six.
  it('what uses a client: its sessions, then their visits and codes by session, in two requests; a client with no session costs one', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await usageScene(page);
    for (const [clientId, what, budget] of [['c-kroger', 'a client with two sessions', 2], ['c-dominos', 'a second live client', 2], ['c-acme', 'a client with no session', 1]]) {
      const expected = await usageFromWholeLists(page, clientId);
      fake.reset();
      const usage = await clientUsage(page, clientId);
      const addresses = addressesOf(fake.requests);
      assert.deepEqual(usageIds(usage), expected, `${what}: the same sessions, visits and codes as the whole lists hold for it`);
      assert.deepEqual(wholeListReads(addresses), [], `${what}: no visit or code is read except by its session`);
      assert.equal(fake.count(), budget, `${what}: ${addresses.join(' | ')}`);
      measured.push([`what uses ${what} (was 4 requests, three of them whole lists that grow with every session)`, fake.count(), String(budget)]);
    }
    const kroger = usageIds(await clientUsage(page, 'c-kroger'));
    // (Prompt 72: Kroger stays live when Domino's goes live after it.)
    assert.deepEqual([kroger.live, kroger.sessions, kroger.tracks.length, kroger.tokens.length], [true, [`kroger-${EARLIER}`, `kroger-${DAY}`], 2, 2]);
    assert.deepEqual(usageIds(await clientUsage(page, 'c-acme')), { live: false, sessions: [], tracks: [], tokens: [] });
    assert.equal((await clientUsage(page, 'c-dominos')).live, true);
  });

  it('what uses a client with many sessions: still two requests, 15 sessions to a read, and no address over 1,500 characters', async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await usageScene(page);
    // 45 more days, with the longest ids a session gets (a 40-letter slug and a date), and a visit on the last of them.
    const slug = 'k'.repeat(40);
    const days = Array.from({ length: 45 }, (_unused, index) => `${slug}-2026-${String(1 + Math.floor(index / 28)).padStart(2, '0')}-${String(1 + (index % 28)).padStart(2, '0')}`);
    for (const id of days) await page.createSession({ id, clientId: 'c-kroger', date: id.slice(-10), sectionIds: [], status: 'completed' });
    fake.add('tracks', { AppId: 'track-old', SessionId: days.at(-1), ClientId: 'c-kroger', JoinedVia: 'manual', CreatedAt: '2026-02-17T10:00:00.000Z', ResumeCount: 0 });
    const expected = await usageFromWholeLists(page, 'c-kroger');
    fake.reset();
    const usage = usageIds(await clientUsage(page, 'c-kroger'));
    assert.deepEqual(usage, expected);
    assert.equal(usage.sessions.length, 47);
    assert.ok(usage.tracks.includes('track-old'), 'a visit of the 47th session is found');
    assert.equal(fake.count(), 2);
    const parts = fake.requests.flatMap((entry) => entry.parts ?? []);
    assert.equal(parts.filter((part) => part.list === 'tracks').length, 4, '47 sessions are four reads of the visits');
    assert.equal(parts.filter((part) => part.list === 'qrtokens').length, 4);
    const longest = Math.max(...parts.map((part) => part.url.length));
    assert.ok(longest <= 1500, `the longest address is ${longest} characters`);
    measured.push(['what uses a client with 47 sessions (longest address, characters)', longest, '1500']);
  });

  it("a session's newest codes: one read by the session, newest first, six at most, and only that session's", async () => {
    const fake = await site();
    const page = await freshPage({ sharePoint: fake.settings });
    await usageScene(page);
    await page.activateClient('c-kroger', DAY);
    const made = [];
    for (let count = 0; count < 5; count += 1) made.push((await page.provisionQrToken('c-kroger')).id);
    const all = (await page.listQrTokens()).filter((token) => token.sessionId === `kroger-${DAY}`).map((token) => token.id);
    assert.equal(all.length, 7, 'two from before and five now');
    fake.reset();
    const shown = await recentCodes(page, `kroger-${DAY}`, 'c-kroger');
    assert.deepEqual(shown.map((token) => token.id), all.reverse().slice(0, 6));
    assert.equal(shown[0].id, made.at(-1), 'newest first');
    assert.equal(fake.count(), 1);
    assert.deepEqual(wholeListReads(addressesOf(fake.requests)), []);
    measured.push(["a session's newest check-in codes (was the whole QRTokens list)", fake.count(), '1']);
    assert.deepEqual(await recentCodes(page, `dominos-${DAY}`, 'c-kroger'), [], "another client's session holds none of this client's codes");
  });
});

