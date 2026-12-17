// Prompt 52, Phase 7: a client's Guests & QR as the v2 design draws it (pages 38 to 44). Run: node --test scripts/test-guests-view.js (part of
// `npm test`). What this holds, in plain JS and on the mocked SharePoint REST (scripts/sharepoint-fake.js): the status words of the chips and of
// the filter, the search and the filter, the Guest list's lines, the live banner's words, the Add and Edit guest drawer's checks and what each
// writes (a guest's Industry and Region, schema 10, and its group), the Delete QR code dialog's sentence and what it writes, and the QR dialog's
// line. What it does not hold: the screen itself (admin-guests.spec.ts, amended in Phase 8).
import './fresh-page.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createSharePointFake } from './sharepoint-fake.js';
import {
  STATUS_FILTERS, chipWord, filterGuests, needWords, generateWords, showingWords, liveWords, guestProblems, guestFields, guestChanges,
  deleteCodeLead, qrLine, deleteGuestCode,
} from '../migration/src/lib/admin/guests-view.js';

const row = (name, key, more = {}) => ({ visitor: { id: `v-${name}`, displayName: name, guestGroup: more.group ?? '' }, key, code: more.code ?? null, joined: key === 'joined' || key === 'completed' });
const rows = [
  row('Ada Lovelace', 'waiting', { group: 'Store operations' }),
  row('Grace Hopper', 'joined'),
  row('Alan Turing', 'none', { group: 'Leadership' }),
  row('Edsger Dijkstra', 'completed', { group: 'Leadership' }),
  row('Barbara Liskov', 'disabled'),
];

describe('the status words (design pages 40 and 42)', () => {
  it('each status has the design\'s word on its chip; a finished guest still says Completed', () => {
    assert.deepEqual(['none', 'waiting', 'joined', 'completed', 'disabled'].map(chipWord), ['No code yet', 'Unused', 'Scanned', 'Completed', 'Disabled']);
  });

  it('the filter offers All QR statuses first, then each status; Scanned holds the joined and the finished', () => {
    assert.deepEqual(STATUS_FILTERS.map((entry) => entry.label), ['All QR statuses', 'No code yet', 'Unused', 'Scanned', 'Disabled']);
    assert.deepEqual(filterGuests(rows, { status: 'scanned' }).map((entry) => entry.visitor.displayName), ['Grace Hopper', 'Edsger Dijkstra']);
    assert.deepEqual(filterGuests(rows, { status: 'none' }).map((entry) => entry.visitor.displayName), ['Alan Turing']);
    assert.equal(filterGuests(rows, { status: '' }).length, 5);
  });

  it('the search finds a name or a group, whatever the case and the spaces', () => {
    assert.deepEqual(filterGuests(rows, { query: '  ada ' }).map((entry) => entry.visitor.displayName), ['Ada Lovelace']);
    assert.deepEqual(filterGuests(rows, { query: 'LEADERSHIP' }).map((entry) => entry.visitor.displayName), ['Alan Turing', 'Edsger Dijkstra']);
    assert.deepEqual(filterGuests(rows, { query: 'leadership', status: 'none' }).map((entry) => entry.visitor.displayName), ['Alan Turing']);
  });
});

describe('the Guest list\'s lines', () => {
  it('says who still needs a code, and the button says how many it makes', () => {
    assert.equal(needWords(2), '2 guests still need a code.');
    assert.equal(needWords(1), '1 guest still needs a code.');
    assert.equal(needWords(0), 'Every guest has a code.');
    assert.equal(generateWords(2), 'Generate 2 missing codes');
    assert.equal(generateWords(1), 'Generate 1 missing code');
  });

  it('the foot says which guests show', () => {
    assert.equal(showingWords({ from: 1, to: 5, total: 6 }), 'Showing 1–5 of 6 guests');
    assert.equal(showingWords({ from: 1, to: 1, total: 1 }), 'Showing 1 guest');
    assert.equal(showingWords({ from: 0, to: 0, total: 0 }), '');
  });

  it('the live banner names the client and the day', () => {
    assert.equal(liveWords({ name: 'Domino’s' }, { date: '2026-12-04' }), 'Domino’s · 4 Dec 2026');
    assert.equal(liveWords(null, { date: '2026-12-04', clientId: 'c-dominos' }), 'c-dominos · 4 Dec 2026');
  });

  it('the QR dialog says the code\'s state and its session', () => {
    assert.equal(qrLine(row('Ada', 'waiting'), { date: '2026-12-04' }), 'Unused · 4 Dec 2026 session');
    assert.equal(qrLine(row('Ada', 'joined'), { date: '2026-12-04' }), 'Scanned · 4 Dec 2026 session');
  });

  it('Delete QR code (design page 44) keeps the guest', () => {
    assert.equal(deleteCodeLead('Ada Lovelace'), 'Ada Lovelace will stay on the guest list, but the current code and sign-in link will no longer work.');
  });
});

describe('the Add and Edit guest drawer (design pages 39 and 41)', () => {
  const visitors = [{ id: 'v-1', displayName: 'Ada Lovelace' }, { id: 'v-2', displayName: 'Grace Hopper' }];

  it('a name is required and must not already be on the list (whatever its case); the guest edited may keep its own', () => {
    assert.deepEqual(guestProblems({ name: '  ' }, { visitors }), { name: 'Enter the guest’s name.' });
    assert.deepEqual(guestProblems({ name: 'ada  lovelace' }, { visitors }), { name: 'Ada Lovelace is already on the list.' });
    assert.deepEqual(guestProblems({ name: 'Ada Lovelace' }, { visitors, ignoreId: 'v-1' }), {});
    assert.deepEqual(guestProblems({ name: 'Alan Turing', region: 'x'.repeat(61) }, { visitors }), { region: 'Keep the region to 60 characters.' });
  });

  it('Add writes the name tidied, and the group, industry and region only when given', () => {
    assert.deepEqual(guestFields({ name: '  Alan   Turing ', group: '', industry: '', region: '' }, 's-1'), { sessionId: 's-1', displayName: 'Alan Turing', enabled: true });
    assert.deepEqual(guestFields({ name: 'Alan Turing', group: ' Leadership ', industry: 'Consumer', region: ' South ' }, 's-1'),
      { sessionId: 's-1', displayName: 'Alan Turing', enabled: true, guestGroup: 'Leadership', industry: 'Consumer', region: 'South' });
  });

  it('Edit writes only what changed, and an emptied field is cleared', () => {
    const guest = { id: 'v-1', displayName: 'Ada Lovelace', guestGroup: 'Store operations', industry: 'Consumer', region: '' };
    assert.deepEqual(guestChanges(guest, { name: 'Ada Lovelace', group: 'Store operations', industry: 'Consumer', region: '' }), {});
    assert.deepEqual(guestChanges(guest, { name: 'Ada King', group: '', industry: 'Consumer', region: 'North' }), { displayName: 'Ada King', guestGroup: '', region: 'North' });
  });
});

describe('on SharePoint (mocked): what the drawer and Delete QR code write', () => {
  const realFetch = globalThis.fetch;
  let copies = 0;
  afterEach(() => { globalThis.fetch = realFetch; });

  async function site() {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?guests-view=${copies += 1}`);
    ds.configure({ sharePoint: fake.settings });
    return { fake, ds };
  }
  const item = (fake, list, id) => fake.lists.get(list).find((entry) => entry.AppId === id);

  it('a guest\'s industry and region reach their columns, and an edit changes them', async () => {
    const { fake, ds } = await site();
    // (Prompt 66: a guest belongs to a session that exists and has not ended.)
    fake.add('sessions', { AppId: 's-1', Title: '', ClientId: 'kroger', SessionDate: '2026-12-18T00:00:00Z', SectionIds: '[]', Status: 'not-started' });
    const made = await ds.createVisitor(guestFields({ name: 'Alan Turing', group: 'Leadership', industry: 'Consumer', region: 'South' }, 's-1'));
    assert.deepEqual([item(fake, 'visitorroster', made.id).Industry, item(fake, 'visitorroster', made.id).Region, item(fake, 'visitorroster', made.id).GuestGroup], ['Consumer', 'South', 'Leadership']);
    await ds.updateVisitor(made.id, guestChanges(made, { name: 'Alan Turing', group: 'Leadership', industry: 'Financial Services', region: '' }));
    assert.deepEqual([item(fake, 'visitorroster', made.id).Industry, item(fake, 'visitorroster', made.id).Region || ''], ['Financial Services', '']);
  });

  it('Delete QR code expires the guest\'s code that nobody has scanned, and leaves the guest', async () => {
    const { fake, ds } = await site();
    fake.add('qrtokens', { AppId: 'tok-1', Title: 'tok-1', ClientId: 'c-1', SessionId: 's-1', VisitorId: 'v-1', Used: false });
    await deleteGuestCode(ds, { id: 'tok-1', used: false }, new Date('2026-12-04T10:00:00Z'));
    assert.equal(item(fake, 'qrtokens', 'tok-1').Used, true);
    assert.ok(String(item(fake, 'qrtokens', 'tok-1').ExpiredAt).startsWith('2026-12-04T10:00:00'));
    await assert.rejects(deleteGuestCode(ds, { id: 'tok-1', used: true }), (error) => error.code === 'code-used');
  });
});
