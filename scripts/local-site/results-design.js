// The local site's scenario "results-design" (Prompt 59): Results as the 11 Dec 2026 design draws it (docs/design/PMS-Admin-v4-designs.pdf, pages 49
// to 64), so the build can be put beside each page with the same kind of data. Three clients (Domino's, Kroger, Target), each with the confidence
// check and four activities that hold one question of every kind the design draws: a graded single choice, true or false, a 1 to 5 scale, a
// ranking, Art of the Possible and a written answer. Domino's is live on the scenarios' day with nine guests (eight answered, one only joined); the
// other sessions ended, in four fiscal quarters, with their summaries written by the dashboard's own code; one is planned.
//
// Every session answers ITS OWN copy of the client's activities (Prompt 52, Phase 3), so the questions are read back from the session, never from
// the client's template. Development only: no page imports it.

import { checkContent } from '../../migration/src/lib/setup/sample-clients.js';
import { encodeAnswer } from '../../migration/src/lib/participant/aop-answer.js';

const GUESTS = ['Avery Chen', 'Jordan Ellis', 'Morgan Patel', 'Sam Rivera', 'Riley Brooks', 'Jamie Reed', 'Casey Nguyen', 'Taylor Kim', 'Cameron Fox', 'Drew Lopez', 'Quinn Baker', 'Reese Adams', 'Skyler Diaz', 'Rowan Blake'];
const COMMENTS = [
  'A short training guide and an example from another store.', 'More time to try it on a quieter shift.', 'Training for shift leads, and time to practise.',
  'Show us an example from a store that already tried it.', 'A one-page training guide would make it easier to brief the team.', 'Give us time to practice on a quieter shift.',
  'Clear examples and some training before we start.', 'Support from the regional team in the first week.', 'Time, mostly: the stores are busy.', 'Training and support for new managers.',
];
const CRITERIA = (slug) => [['Impact', 'favours', 'High: guests would feel it.'], ['Feasibility', 'favours', 'High: it could start this quarter.'], ['Readiness', 'favours', 'High: the team is ready.']]
  .map(([label, direction, hint], at) => ({ id: `c-${slug}-${at + 1}`, label, hint, direction }));
const IDEAS = [['Queue prediction', [3, 2, 2]], ['Shift planning', [3, 3, 3]], ['Stock alerts', [2, 3, 2]]];

/** One client's record and its activities (the template its sessions copy). */
function contentOf(clientId, name, slug, repeat = 1) {
  const questions = [];
  const sections = [];
  for (let round = 0; round < repeat; round += 1) {
    const tag = repeat === 1 ? slug : `${slug}${round + 1}`;
    const more = repeat === 1 ? '' : ` (round ${round + 1})`;
    const option = (id, label, correct = null, value = label) => ({ id: `o-${tag}-${id}`, label, correct, value, imageUrl: null });
    questions.push(
      { id: `q-${tag}-pilot`, sectionId: `sec-${tag}-know`, type: 'single-select', prompt: `Which change would you try first?${more}`, options: [option('p1', 'Run a short pilot', true), option('p2', 'Roll out to all stores', false), option('p3', 'Wait for more data', false)] },
      { id: `q-${tag}-measure`, sectionId: `sec-${tag}-know`, type: 'true-false', prompt: `True or false: Every pilot needs a defined success measure.${more}`, options: [option('mt', 'True', true, true), option('mf', 'False', false, false)] },
      { id: `q-${tag}-ready`, sectionId: `sec-${tag}-know`, type: 'confidence-continuum', prompt: `How ready are you to run a short pilot?${more}`, options: [1, 2, 3, 4, 5].map((step) => option(`r${step}`, String(step), null, step)) },
      { id: `q-${tag}-rank`, sectionId: `sec-${tag}-priority`, type: 'ranked-voting', prompt: `Rank these improvements in the order you would tackle them.${more}`, options: [option('k1', 'Reduce wait time'), option('k2', 'Simplify training'), option('k3', 'Improve reporting')] },
      { id: `q-${tag}-words`, sectionId: `sec-${tag}-survey`, type: 'open-text-feedback', prompt: `What would help you put these ideas into practice?${more}`, options: [] },
    );
    sections.push(
      { id: `sec-${tag}-know`, title: `Knowledge check${more}`, order: round * 4 + 1, questionIds: [`q-${tag}-pilot`, `q-${tag}-measure`, `q-${tag}-ready`] },
      { id: `sec-${tag}-priority`, title: `Priority setting${more}`, order: round * 4 + 2, questionIds: [`q-${tag}-rank`] },
      { id: `sec-${tag}-aop`, title: `Art of the Possible${more}`, order: round * 4 + 3, questionIds: [`q-${tag}-aop`] },
      { id: `sec-${tag}-survey`, title: `Feedback survey${more}`, order: round * 4 + 4, questionIds: [`q-${tag}-words`] },
    );
  }
  return {
    slug, tags: Array.from({ length: repeat }, (_, round) => (repeat === 1 ? slug : `${slug}${round + 1}`)),
    client: {
      id: clientId, name, slug, status: 'active', logoUrl: null, primaryColor: '#0F6B43', secondaryColor: '#64748B', themeVersion: 1,
      theme: { version: 1, primary: '#0F6B43', accent: null, assets: { hero: null, logo: null, background: null, tile: null }, copy: { eventTitle: `${name} day`, eventSubtitle: '', welcomeLine: '', logoText: name } },
    },
    sections: sections.map((section) => ({ ...section, enabled: true, description: '', clientId, industryTags: [] })),
    questions: questions.map(({ options, ...question }, order) => ({ ...question, optionIds: options.map((entry) => entry.id), order, layout: null })),
    options: questions.flatMap((question) => question.options.map((entry) => ({ ...entry, questionId: question.id }))),
  };
}

/** A client and its activities written to the site: the check, then for each round the five questions and the Art of the Possible one. */
async function seedContent(ds, content) {
  await ds.createClient(content.client);
  const check = checkContent(content.client.id, content.slug);
  for (const entry of [...content.options, ...check.options]) await ds.createOption(entry);
  for (const question of [...content.questions, ...check.questions]) await ds.createQuestion(question);
  for (const tag of content.tags) {
    const ideaIds = IDEAS.map((_, at) => `o-${tag}-idea-${at + 1}`);
    for (const [at, [label]] of IDEAS.entries()) await ds.createOption({ id: ideaIds[at], questionId: `q-${tag}-aop`, ...ds.matrixRowFields({ label, people: '0' }) });
    await ds.createQuestion({ id: `q-${tag}-aop`, sectionId: `sec-${tag}-aop`, type: 'art-of-the-possible', prompt: 'How would you rate each idea on these criteria?', optionIds: ideaIds, order: 1, criteria: CRITERIA(tag) });
  }
  for (const section of [...check.sections, ...content.sections]) await ds.createSection(section);
}

/**
 * @param {any} fake the mocked site @param {any} ds the data layer pointed at it @param {{ int: Function, pick: Function, next: Function }} r
 * @param {{ day: string, adminName: string, visitRows: (fake: any) => any }} options
 */
export async function resultsDesignDays(fake, ds, r, { day, adminName, visitRows, long = false }) {
  const summaries = await import('../../migration/src/lib/admin/session-summaries.js');
  const page = await import('../../migration/src/lib/data/dataService.js');
  page.configure({ sharePoint: fake.settings });
  const rows = visitRows(fake);
  const clients = long ? [contentOf('c-dominos', 'Domino’s', 'dominos', 6)] : [contentOf('c-dominos', 'Domino’s', 'dominos'), contentOf('c-kroger', 'Kroger', 'kroger'), contentOf('c-target', 'Target', 'target')];
  for (const content of clients) await seedContent(ds, content);

  /** One session run through: `people` joined, the first `answered` answered everything, `afters` of them the After too. */
  const run = async (clientId, date, title, { people, answered = people, afters = answered, end = true, lift = 1 }) => {
    const { session } = await ds.activateClient(clientId, date);
    await ds.updateSession(session.id, { title, startTime: '09:30' });
    const own = await ds.getSession(session.id);
    const sections = [];
    for (const id of own.sectionIds ?? []) sections.push(await ds.getSection(id));
    const check = sections.find((section) => section?.kind === 'confidence-check');
    const steps = check ? [...(await ds.getSectionQuestions(check))[0].options].sort((a, b) => Number(a.value) - Number(b.value)) : [];
    const checkId = check ? check.questionIds[0] : null;
    const questions = [];
    for (const section of sections.filter((each) => each && each !== check)) questions.push(...await ds.getSectionQuestions(section));
    for (let index = 0; index < people; index += 1) {
      const id = `t-${session.id}-${String(index + 1).padStart(2, '0')}`;
      const at = (minute, second = 0) => `${date}T14:${String(Math.min(59, 30 + minute)).padStart(2, '0')}:${String(second % 60).padStart(2, '0')}.000Z`;
      rows.track({ AppId: id, SessionId: session.id, ClientId: clientId, JoinedVia: index === people - 1 ? 'manual' : 'qr', ParticipantName: index < GUESTS.length ? GUESTS[index] : `${GUESTS[index % GUESTS.length]} ${index + 1}`, CreatedAt: at(Math.floor(index / 2)), ...(index === 1 ? { ResumeCount: 1, LastResumedAt: at(6) } : {}) });
      if (index >= answered) continue;
      const before = [3, 2, 3, 4, 3, 4, 5, 4, 3, 2, 4, 3, 3, 4][index % 14];
      const after = Math.min(5, before + (index % 3 === 0 ? 0 : lift));
      const records = [];
      if (checkId) records.push({ questionId: `${checkId}@before`, answer: steps[before - 1].id, firstAnswer: steps[before - 1].id, attempts: 1, correct: null, answeredAt: at(1, index) });
      for (const question of questions) {
        const options = question.options ?? [];
        const stamp = at(2 + (index % 5), index);
        let answer;
        let correct = null;
        if (question.type === 'single-select') { answer = options[index < 5 ? 0 : index < 7 ? 1 : 2].id; correct = index < 5; }
        else if (question.type === 'true-false') { answer = options[index < 6 ? 0 : 1].id; correct = index < 6; }
        else if (question.type === 'confidence-continuum') answer = options[[3, 3, 1, 3, 4, 2, 3, 4, 3, 2, 4, 3][index % 12]].id;
        else if (question.type === 'ranked-voting') answer = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [0, 1, 2], [2, 0, 1], [1, 0, 2], [0, 1, 2]][index % 7].map((place) => options[place].id);
        else if (question.type === 'art-of-the-possible') {
          if (index >= answered - 1) continue; // (one guest fewer rated the ideas, as the design's "7 answered")
          answer = encodeAnswer(Object.fromEntries(options.map((option, row) => [option.id, Object.fromEntries((question.criteria ?? []).map((criterion, column) => [criterion.id, Math.max(1, Math.min(3, IDEAS[row][1][column] - ((index + row + column) % 4 === 0 ? 1 : 0)))]))])));
        } else {
          if (index >= answered - 1) continue;
          answer = COMMENTS[(index + date.length) % COMMENTS.length];
        }
        records.push({ questionId: question.id, answer, firstAnswer: answer, attempts: 1, correct, answeredAt: stamp });
      }
      if (checkId && index < afters) records.push({ questionId: `${checkId}@after`, answer: steps[after - 1].id, firstAnswer: steps[after - 1].id, attempts: 1, correct: null, answeredAt: at(20, index) });
      rows.answers(id, session.id, clientId, records);
    }
    if (end) {
      await ds.endSession(session.id);
      await summaries.writeSummary(session.id, { writtenBy: adminName, startMonth: 7 });
    } else await ds.updateSession(session.id, { status: 'in-progress' });
    return session;
  };

  if (long) return run('c-dominos', '2026-10-14', 'A long session', { people: 60, answered: 58 });
  // Earlier quarters (the trend), then this quarter's ended sessions, then today's live one. A session is live one at a time, so each ends before the next.
  await run('c-dominos', '2026-02-11', 'Winter briefing', { people: 10, lift: 0 });
  await run('c-kroger', '2026-05-20', 'Spring planning', { people: 11 });
  await run('c-dominos', '2026-08-19', 'Summer review', { people: 12 });
  await run('c-dominos', '2026-10-05', 'Franchise onboarding', { people: 12 });
  await run('c-kroger', '2026-10-07', 'Retail kickoff', { people: 14 });
  await run('c-target', '2026-10-08', 'Stores workshop', { people: 8 });
  await run('c-dominos', '2026-10-12', 'Operations check-in', { people: 11 });
  await run('c-kroger', '2026-10-14', 'Regional briefing', { people: 13, answered: 12 });
  const live = await run('c-dominos', day, 'Store leadership Q&A', { people: 9, answered: 8, end: false });
  // The live session's codes: seven scanned, two not yet, one expired.
  for (let index = 0; index < 10; index += 1) {
    rows.code({ AppId: `qr-${live.id}-${index + 1}`, SessionId: live.id, ClientId: 'c-dominos', Used: index < 7, UsedAt: index < 7 ? `${day}T14:3${index}:00.000Z` : null, ExpiredAt: index === 9 ? `${day}T15:00:00.000Z` : null });
  }
  // A session planned for tomorrow (nobody has joined).
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  await ds.planSession({ id: `kroger-${next}-0930`, clientId: 'c-kroger', date: next, startTime: '09:30', title: 'Leadership offsite', plannedDate: next }).catch(() => null);
  return live;
}
