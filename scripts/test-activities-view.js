// Prompt 52, Phase 5: a client's Activities for one session (design pages 21 to 31). Run: node --test scripts/test-activities-view.js (part of
// `npm test`). What this holds, in plain JS and on the mocked SharePoint REST (scripts/sharepoint-fake.js): the session picker's choices and the
// one it opens on (the address's ?session= first, then the live session, then the next one, then the client's template); which activities and
// which confidence check belong to the choice; the Reorder dialog's draft, its line and the one save it sends (only the rows that moved); the
// head's count; the delete dialog's words; and a confidence check added to one session, which that session alone lists. What it does not hold:
// the screens themselves (the client-content and content-activities specs, amended in Phase 8).
import { liveAt } from './live-fixture.js';
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import {
  TEMPLATE, sessionChoices, pickSession, ownedActivities, ownedCheck, moveInOrder, orderChanges, movedWords, orderSummary, savedOrderWords,
  deleteActivityLead, place, templateSavedWords,
} from '../migration/src/lib/admin/activities-view.js';
import { addCheckActivity } from '../migration/src/lib/admin/session-activities.js';

// (Prompt 72: the live session is the one whose own row says so; the rules were handed the settings item until then.)
const LIVE = 'acme-2026-12-04';
const of = (id, date, more = {}) => ({ id, clientId: 'c-acme', date, startTime: '09:00', status: 'not-started', ...more });
const sessions = [
  of('acme-2026-11-02', '2026-11-02', { status: 'completed' }),
  of('acme-2026-12-04', '2026-12-04'),
  of('acme-2027-01-15', '2027-01-15'),
  of('other-2026-12-04', '2026-12-04', { clientId: 'c-other' }),
];

describe('the session picker (design page 21)', () => {
  // The picker words a session by today's date (lib/admin/today-sessions.js), so today is one fixed day: before the 4 Dec session, after the 2 Nov one.
  beforeEach(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-01T12:00:00Z') }));
  afterEach(() => mock.timers.reset());

  it('lists the client\'s sessions, the live one first, in the design\'s words, and the client\'s template last', () => {
    const choices = sessionChoices(liveAt(sessions, LIVE), { clientId: 'c-acme' });
    assert.deepEqual(choices.map((choice) => [choice.value, choice.label]), [
      ['acme-2026-12-04', '4 Dec 2026 · Live session'],
      ['acme-2027-01-15', '15 Jan 2027 · Upcoming'],
      ['acme-2026-11-02', '2 Nov 2026 · Ended'],
      [TEMPLATE, 'Client template'],
    ]);
  });

  it('names the time too when two sessions share a day', () => {
    const two = [of('a-1', '2027-01-15'), of('a-2', '2027-01-15', { startTime: '14:00' })];
    assert.deepEqual(sessionChoices(two, { clientId: 'c-acme' }).map((choice) => choice.label).slice(0, 2),
      ['15 Jan 2027, 9:00 AM · Upcoming', '15 Jan 2027, 2:00 PM · Upcoming']);
  });

  it('a client with no session has the template alone', () => {
    assert.deepEqual(sessionChoices([], { clientId: 'c-acme' }), [{ value: TEMPLATE, label: 'Client template', stage: '' }]);
  });

  it('opens on the session the address names (View activities), else the live one, else the next one, else the template', () => {
    const choices = sessionChoices(liveAt(sessions, LIVE), { clientId: 'c-acme' });
    assert.equal(pickSession(choices, { asked: 'acme-2026-11-02' }), 'acme-2026-11-02');
    assert.equal(pickSession(choices, { asked: TEMPLATE }), TEMPLATE, 'the template may be asked for');
    assert.equal(pickSession(choices, { asked: 'not-a-session' }), 'acme-2026-12-04', 'a session not of this client is not opened');
    assert.equal(pickSession(choices, {}), 'acme-2026-12-04');
    const none = sessionChoices(sessions, { clientId: 'c-acme' });
    assert.equal(pickSession(none, {}), 'acme-2026-12-04', 'nothing live: the soonest upcoming');
    const ended = sessionChoices([sessions[0]], { clientId: 'c-acme' });
    assert.equal(pickSession(ended, {}), TEMPLATE, 'only ended sessions: the template');
  });
});

describe('the activities of the choice', () => {
  const rows = [
    { id: 't-1', clientId: 'c-acme', sessionId: '', order: 2 },
    { id: 't-2', clientId: 'c-acme', sessionId: null, order: 1 },
    { id: 't-check', clientId: 'c-acme', kind: 'confidence-check', order: 0 },
    { id: 's-1', clientId: 'c-acme', sessionId: 'acme-2026-12-04', order: 2 },
    { id: 's-2', clientId: 'c-acme', sessionId: 'acme-2026-12-04', order: 1 },
    { id: 's-check', clientId: 'c-acme', sessionId: 'acme-2026-12-04', kind: 'confidence-check', order: 0 },
    { id: 'x-1', clientId: 'c-acme', sessionId: 'acme-2027-01-15', order: 1 },
    { id: 'o-1', clientId: 'c-other', order: 1 },
  ];

  it('a session\'s are the ones it owns, in order, without its check; the template\'s are the ones no session owns', () => {
    assert.deepEqual(ownedActivities(rows, 'c-acme', 'acme-2026-12-04').map((row) => row.id), ['s-2', 's-1']);
    assert.deepEqual(ownedActivities(rows, 'c-acme', TEMPLATE).map((row) => row.id), ['t-2', 't-1']);
    assert.deepEqual(ownedActivities(rows, 'c-acme', 'acme-2026-11-02'), []);
  });

  it('the check is the choice\'s own', () => {
    assert.equal(ownedCheck(rows, 'c-acme', 'acme-2026-12-04')?.id, 's-check');
    assert.equal(ownedCheck(rows, 'c-acme', TEMPLATE)?.id, 't-check');
    assert.equal(ownedCheck(rows, 'c-acme', 'acme-2027-01-15'), null);
  });

  it('the card\'s count, and the place as the design writes it', () => {
    assert.equal(orderSummary([{ enabled: true }, { enabled: false }, { enabled: true }]), '3 activities · 2 live');
    assert.equal(orderSummary([{ enabled: false }]), '1 activity · 0 live');
    assert.equal(place(1), '01');
    assert.equal(place(12), '12');
  });
});

describe('Reorder (design pages 26, 27 and 29): a draft, and one save of the rows that moved', () => {
  const list = [
    { id: 'a', title: 'History', order: 1 }, { id: 'b', title: 'Innovation', order: 2 }, { id: 'c', title: 'Straight Talk', order: 3 },
  ];
  const start = list.map((row) => row.id);

  it('moves one place, and not past either end', () => {
    assert.deepEqual(moveInOrder(start, 'b', -1), ['b', 'a', 'c']);
    assert.deepEqual(moveInOrder(start, 'b', 1), ['a', 'c', 'b']);
    assert.equal(moveInOrder(start, 'a', -1), null);
    assert.equal(moveInOrder(start, 'c', 1), null);
    assert.equal(moveInOrder(start, 'zz', 1), null);
  });

  it('says where the moved activity went from the order the dialog opened with, and nothing once it is back', () => {
    const draft = moveInOrder(start, 'b', -1);
    assert.equal(movedWords(list, start, draft, 'b'), 'Innovation moved from 02 to 01.');
    assert.equal(movedWords(list, start, moveInOrder(draft, 'b', 1), 'b'), '');
  });

  it('saves only the rows whose place changed, each with its new place', () => {
    assert.deepEqual(orderChanges(list, ['b', 'a', 'c']), [{ id: 'b', order: 1 }, { id: 'a', order: 2 }]);
    assert.deepEqual(orderChanges(list, start), [], 'no change: nothing to send');
    const gaps = [{ id: 'a', order: 4 }, { id: 'b', order: 9 }];
    assert.deepEqual(orderChanges(gaps, ['a', 'b']), [{ id: 'a', order: 1 }, { id: 'b', order: 2 }], 'old gaps close');
  });

  it('the saved toast names the first', () => {
    assert.equal(savedOrderWords(list, ['b', 'a', 'c']), 'Activity order saved. Innovation is now first.');
  });
});

describe('the words of the dialogs', () => {
  it('Delete activity (design page 28) says what a live one does, and whose it is', () => {
    assert.equal(deleteActivityLead({ enabled: true }, { session: true }), 'This activity is live. Deleting it removes it from the session and participants will see the change straight away.');
    assert.equal(deleteActivityLead({ enabled: false }, { session: true }), 'Deleting it removes it from this session, with its questions and their options.');
    assert.equal(deleteActivityLead({ enabled: false }, { session: false }), 'Deleting it removes it from the client template, with its questions and their options. Sessions already planned keep their own copy.');
  });

  it('Save to client template says what it wrote and what it could not remove', () => {
    assert.equal(templateSavedWords({ rows: 12, kept: [], leftovers: [] }, 'Acme'), 'Saved 12 rows as Acme’s client template.');
    assert.equal(templateSavedWords({ rows: 3, kept: [{ id: 'x' }], leftovers: [{ id: 'y' }] }, 'Acme'),
      'Saved 3 rows as Acme’s client template. 1 old activity stays with the session that uses it. 1 row could not be removed and is harmless.');
  });
});

describe('a confidence check added to one session (design page 23)', () => {
  const realFetch = globalThis.fetch;
  let copies = 0;
  afterEach(() => { globalThis.fetch = realFetch; });

  async function site() {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?activities-view=${copies += 1}`);
    ds.configure({ sharePoint: fake.settings });
    fake.add('clients', { AppId: 'c-acme', Title: 'Acme', Name: 'Acme', Slug: 'acme', Status: 'active' });
    fake.add('sessions', { AppId: 'acme-1', Title: 'acme-1', ClientId: 'c-acme', SessionDate: '2026-12-04T00:00:00Z', Status: 'not-started', SectionIds: JSON.stringify(['s-a']), ParticipationMode: 'staff', ActivityFlow: 'sequential' });
    fake.add('sessions', { AppId: 'acme-2', Title: 'acme-2', ClientId: 'c-acme', SessionDate: '2026-12-05T00:00:00Z', Status: 'not-started', SectionIds: '[]', ParticipationMode: 'staff', ActivityFlow: 'sequential' });
    return { fake, ds };
  }
  const row = (fake, list, id) => fake.lists.get(list).find((item) => item.AppId === id);

  it('is that session\'s: it carries the session\'s id, the session lists it and asks it, and the other session and the template do not change', async () => {
    const { fake, ds } = await site();
    const check = await addCheckActivity(ds, { clientId: 'c-acme', sessionId: 'acme-1' });
    assert.equal(row(fake, 'sections', check.id).SessionId, 'acme-1');
    assert.equal(row(fake, 'sections', check.id).Kind, 'confidence-check');
    assert.deepEqual(JSON.parse(row(fake, 'sections', check.id).QuestionIds).length, 1);
    assert.deepEqual(JSON.parse(row(fake, 'sessions', 'acme-1').SectionIds), ['s-a', check.id]);
    assert.equal(row(fake, 'sessions', 'acme-1').ConfidenceCheck, true);
    assert.deepEqual(JSON.parse(row(fake, 'sessions', 'acme-2').SectionIds), []);
    assert.equal(fake.lists.get('options').length, 5, 'five steps, 1 to 5');
  });

  it('in the template is no session\'s, and no session lists it', async () => {
    const { fake, ds } = await site();
    const check = await addCheckActivity(ds, { clientId: 'c-acme', sessionId: '' });
    assert.ok(!row(fake, 'sections', check.id).SessionId);
    assert.deepEqual(JSON.parse(row(fake, 'sessions', 'acme-1').SectionIds), ['s-a']);
  });
});
