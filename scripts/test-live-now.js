// Prompt 72, Phase 4 (the owner, 18 Dec 2026): the admin screens of many live sessions. Today's "Live now" panel (a card for every live session,
// six and then "Show all (N)"), the limit's words, Today's refresh as ONE request whether one session is live or ten, the client page's "Live now"
// line and "Live | N participants" rows, Results' "Live | N", the Live display's choice when several are live, and that no rule of the admin
// screens is handed "the live session" any more: each reads a session's own row.
// Run: node --test scripts/test-live-now.js (part of npm test). It counts its own requests: the refresh is one, with one session live and with ten.
import './fresh-page.js';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { LIVE_SHOWN, atCap, capWords, liveCards, participantsWords, shownCards } from '../migration/src/lib/admin/live-now.js';
import { countsBySession, liveTrackQueries, loadToday, pollToday } from '../migration/src/lib/admin/admin-today.js';
import { liveLine, sessionRows } from '../migration/src/lib/admin/session-plan.js';
import { liveWord } from '../migration/src/lib/admin/admin-results.js';
import { SEVERAL_LIVE, liveChoice } from '../migration/src/lib/admin/live-view.js';
import { heldLive, liveClientOf } from '../migration/src/lib/admin/today-sessions.js';
import { guestSessionChoices } from '../migration/src/lib/admin/guests-view.js';
import { clientRows } from '../migration/src/lib/admin/admin-clients.js';
import { dayEnd } from '../migration/src/lib/schema/live-rule.js';
import { createSharePointFake } from './sharepoint-fake.js';

const ROOT = path.join(import.meta.dirname, '..');
const NOW = Date.now();
const DAY = new Date(NOW - new Date(NOW).getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.parse(`${DAY}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const at = (minutesAgo) => new Date(NOW - minutesAgo * 60_000).toISOString();
/** A session live now, started `minutesAgo`. */
const live = (id, clientId, minutesAgo = 10, more = {}) => ({ id, clientId, date: DAY, status: 'in-progress', isLive: true, liveSince: at(minutesAgo), liveUntil: dayEnd(NOW), title: `${id} title`, ...more });
/** A session left open: started yesterday, never ended. */
const leftOpen = (id, clientId) => ({ id, clientId, date: YESTERDAY, status: 'in-progress', isLive: true, liveSince: at(26 * 60), liveUntil: dayEnd(NOW - 86_400_000), title: `${id} title` });
const planned = (id, clientId, more = {}) => ({ id, clientId, date: DAY, status: 'not-started', title: `${id} title`, ...more });
const NAMES = { kroger: 'Kroger', att: 'AT&T' };
const nameOf = (id) => NAMES[id] ?? id;

describe('Today\'s Live now panel', () => {
  const sessions = [planned('k0', 'kroger'), live('k1', 'kroger', 30), live('a1', 'att', 5), leftOpen('k9', 'kroger'), { id: 'done', clientId: 'att', date: DAY, status: 'completed', isLive: false }];

  it('has a card for every live session, the latest started first, then the ones left open; never a planned or an ended one', () => {
    const cards = liveCards({ sessions, counts: { k1: 12, a1: 1 }, nameOf, today: DAY, now: NOW });
    assert.deepEqual(cards.map((card) => [card.id, card.clientName, card.state, card.joined]), [
      ['a1', 'AT&T', 'Live', '1 participant'], ['k1', 'Kroger', 'Live', '12 participants'], ['k9', 'Kroger', 'Left open', '0 participants'],
    ]);
    assert.equal(cards[0].title, 'a1 title');
    assert.match(cards[0].since, /^since \d/);
    assert.ok(cards.every((card) => card.mayEnd));
  });

  it('shows a person the sessions they may see, and End only on those they may run', () => {
    const cards = liveCards({ sessions, nameOf, today: DAY, now: NOW, maySee: (place) => place.clientId === 'kroger', mayRun: (place) => place.sessionId === 'k1' });
    assert.deepEqual(cards.map((card) => [card.id, card.mayEnd]), [['k1', true], ['k9', false]]);
  });

  it('draws six cards and then "Show all (N)"', () => {
    const many = liveCards({ sessions: Array.from({ length: 10 }, (_, index) => live(`s${index}`, 'kroger', index)), nameOf, today: DAY, now: NOW });
    assert.equal(LIVE_SHOWN, 6);
    assert.deepEqual([shownCards(many).cards.length, shownCards(many).more], [6, 'Show all (10)']);
    assert.deepEqual([shownCards(many, true).cards.length, shownCards(many, true).more], [10, '']);
    assert.deepEqual([shownCards(many.slice(0, 6)).cards.length, shownCards(many.slice(0, 6)).more], [6, '']);
    assert.equal(participantsWords(1), '1 participant');
  });

  it('at the limit Go live is refused in the limit\'s words; a session already live, and one left open, do not count against it', () => {
    const words = 'The limit of 2 live sessions is reached. End one first, or ask a Super admin to raise the limit in Setup.';
    assert.equal(capWords(2), words);
    assert.equal(atCap({ sessions, limit: 2, targetId: 'k0', today: DAY, now: NOW }), words);
    assert.equal(atCap({ sessions, limit: 2, targetId: 'k1', today: DAY, now: NOW }), '', 'the selected session is one of the live ones');
    assert.equal(atCap({ sessions, limit: 3, targetId: 'k0', today: DAY, now: NOW }), '', 'two live and one left open: under a limit of three');
  });
});

describe('Today reads every live session together', () => {
  let pages = 0;
  async function site(liveCount) {
    const fake = createSharePointFake();
    fake.install();
    const ds = await import(`../migration/src/lib/data/dataService.js?live-now=${pages += 1}`);
    ds.configure({ sharePoint: fake.settings });
    await ds.createClient({ id: 'kroger', name: 'Kroger', slug: 'kroger', status: 'active' });
    await ds.createSection({ id: 'act', clientId: 'kroger', title: 'Activity', order: 1, enabled: true, questionIds: [] });
    const ids = Array.from({ length: liveCount }, (_, index) => `kroger-session-with-a-long-name-${String(index).padStart(2, '0')}`);
    for (const id of ids) {
      await ds.createSession({ id, clientId: 'kroger', date: DAY, status: 'not-started', sectionIds: ['act'], participationMode: 'staff', activityFlow: 'sequential' });
      await ds.goLive({ sessionId: id });
    }
    ids.forEach((id, index) => { for (let person = 0; person <= index; person += 1) fake.add('tracks', { Title: `${id}-${person}`, AppId: `${id}-t${person}`, SessionId: id }); });
    fake.reset();
    return { fake, ds, ids };
  }

  it('the refresh is ONE request with one session live and with ten, and says how many joined each', async () => {
    for (const count of [1, 10]) {
      const { fake, ds, ids } = await site(count);
      const next = await pollToday(ds, { liveIds: ids });
      assert.equal(fake.count(), 1, `${count} live: one request`);
      assert.equal(next.changed, false);
      assert.deepEqual(ids.map((id) => next.counts[id]), ids.map((_, index) => index + 1));
      assert.deepEqual(next.sessions.map((row) => row.id).sort(), ids);
    }
  });

  it('thirty live sessions are still one request: fifteen ids to a read, every read in the one batch', async () => {
    const ids = Array.from({ length: 30 }, (_, index) => `s${index}`);
    assert.deepEqual(liveTrackQueries(ids).map((query) => [query.list, query.columns, query.where.sessionId.length]), [['tracks', ['sessionId'], 15], ['tracks', ['sessionId'], 15]]);
    assert.deepEqual(liveTrackQueries([]), []);
    assert.deepEqual(countsBySession([{ sessionId: 'a' }, { sessionId: 'a' }, { sessionId: 'b' }, {}]), { a: 2, b: 1 });
  });

  it('says the set of live sessions changed when one went live or ended elsewhere', async () => {
    const { ds, ids } = await site(2);
    assert.equal((await pollToday(ds, { liveIds: [ids[0]] })).changed, true, 'one the page did not know');
    await ds.endSession(ids[1]);
    assert.equal((await pollToday(ds, { liveIds: ids })).changed, true, 'one the page knew has ended');
    assert.equal((await pollToday(ds, { liveIds: [ids[0]] })).changed, false);
  });

  it('the load counts every live session\'s participants in the round it already made: no request more with ten live than with one', async () => {
    const cost = [];
    for (const count of [1, 10]) {
      const { fake, ds, ids } = await site(count);
      const data = await loadToday(ds, { clientId: 'kroger', date: DAY, sessionId: ids[0] });
      cost.push(fake.count());
      assert.deepEqual(ids.map((id) => data.counts[id]), ids.map((_, index) => index + 1));
    }
    assert.equal(cost[0], cost[1], `one live ${cost[0]}, ten live ${cost[1]}`);
  });
});

describe('the client\'s page says what is live', () => {
  const client = { id: 'kroger', name: 'Kroger' };
  it('"Live now: {n} sessions", with this client\'s own; a left open session is not live', () => {
    const sessions = [live('k1', 'kroger', 30, { startTime: '09:30' }), live('a1', 'att'), leftOpen('k9', 'kroger'), planned('k0', 'kroger')];
    const line = liveLine({ sessions, client, today: DAY });
    assert.match(line, /^Live now: 2 sessions\. Kroger: /);
    assert.equal(liveLine({ sessions: [live('a1', 'att')], client, today: DAY }), 'Live now: 1 session.');
    assert.equal(liveLine({ sessions: [planned('k0', 'kroger'), leftOpen('k9', 'kroger')], client, today: DAY }), 'Nothing is live. A Producer starts sessions from Today.');
  });

  it('each live row says "Live | N participants" once its count is read', () => {
    const sessions = [live('k1', 'kroger'), live('k2', 'kroger'), planned('k0', 'kroger')];
    const rows = sessionRows(sessions, { clientId: 'kroger', today: DAY, counts: { k1: 12 } });
    assert.deepEqual(Object.fromEntries(rows.map((row) => [row.session.id, [row.stage, row.stageWords]])), { k1: ['Live', 'Live | 12 participants'], k2: ['Live', 'Live'], k0: ['Upcoming', 'Upcoming'] });
  });

  it('several clients are live at once in the list of clients, and the page opens on the one that went live last', () => {
    const clients = [{ id: 'att', name: 'AT&T', status: 'active' }, { id: 'kroger', name: 'Kroger', status: 'active' }, { id: 'vine', name: 'Vine', status: 'active' }];
    const sessions = [live('k1', 'kroger', 30), live('a1', 'att', 5), leftOpen('v9', 'vine')];
    assert.deepEqual(clientRows({ clients, sessions, sections: [], now: NOW }).map((row) => [row.client.id, row.liveNow]), [['att', true], ['kroger', true], ['vine', false]]);
    assert.equal(liveClientOf(sessions, clients, NOW), 'att');
    assert.equal(liveClientOf([leftOpen('v9', 'vine')], clients, NOW), null);
    assert.deepEqual(heldLive(sessions).map((row) => row.id), ['a1', 'k1', 'v9']);
  });

  it('Guests & QR offers every live session of the client, each marked live from its own row', () => {
    const choices = guestSessionChoices([live('k1', 'kroger'), live('k2', 'kroger'), planned('k0', 'kroger'), live('a1', 'att')], { clientId: 'kroger', today: DAY });
    assert.deepEqual(choices.filter((choice) => choice.stage === 'live').map((choice) => choice.value).sort(), ['k1', 'k2']);
  });
});

describe('Results and the Live display', () => {
  it('Results marks every live session "Live | N"', () => {
    assert.equal(liveWord(live('k1', 'kroger'), DAY, 12), 'Live | 12');
    assert.equal(liveWord(live('k1', 'kroger'), DAY, 0), 'Live | 0');
    assert.equal(liveWord(live('k1', 'kroger'), DAY, undefined), 'Live');
    assert.equal(liveWord(leftOpen('k9', 'kroger'), DAY, 4), 'Left open');
    assert.equal(liveWord(planned('k0', 'kroger'), DAY, 4), 'Upcoming');
  });

  it('the Live display opens the one live session by itself, and lists them when several are live', () => {
    assert.deepEqual(liveChoice([live('k1', 'kroger')], NOW), { open: 'k1', choose: [] });
    const several = liveChoice([live('k1', 'kroger', 30), live('a1', 'att', 5), leftOpen('k9', 'kroger')], NOW);
    assert.equal(several.open, null);
    assert.deepEqual(several.choose.map((row) => row.id), ['a1', 'k1'], 'the latest started first; a left open one is not offered as live');
    assert.deepEqual(liveChoice([leftOpen('k9', 'kroger')], NOW), { open: null, choose: [] });
    assert.equal(SEVERAL_LIVE, 'Several sessions are live. Choose one.');
  });
});

describe('no admin rule is handed "the live session"', () => {
  it('nothing under lib/admin or the admin screens reads the settings item\'s pointer, and the one-live words are gone', async () => {
    const folders = ['migration/src/lib/admin', 'migration/src/admin', 'migration/src/admin/ui'];
    const found = [];
    for (const folder of folders) {
      for (const name of await readdir(path.join(ROOT, folder))) {
        if (!/\.(js|ts|svelte)$/.test(name)) continue;
        const source = await readFile(path.join(ROOT, folder, name), 'utf8');
        for (const word of ['activeSessionId', 'activeClientId', 'livePointer', 'pointerStatus', 'pointerWord', 'oneLiveWords', 'ONE_LIVE_LIMIT', 'switchDialog', 'needsSwitchConfirmation', 'takes the place of', 'One session can be live at a time']) {
          if (source.includes(word) && !(name === 'session-delete.js' && word === 'activeSessionId')) found.push(`${folder}/${name}: ${word}`);
        }
      }
    }
    assert.deepEqual(found, []);
  });

  it('Today\'s share card and the Previous sessions links are the session\'s own link, index.html?s=<id>', async () => {
    const links = await readFile(path.join(ROOT, 'migration/src/lib/admin/admin-links.ts'), 'utf8');
    assert.match(links, /sessionPageUrl = async \(sessionId: string\).*sessionLink\(await participantPageUrl\(\), sessionId\)/);
    for (const name of ['TodayShare.svelte', 'TodaySessions.svelte']) {
      const source = await readFile(path.join(ROOT, 'migration/src/admin', name), 'utf8');
      assert.match(source, /sessionPageUrl\(/, name);
      assert.doesNotMatch(source, /[^a-zA-Z]participantPageUrl\(/, name);
    }
  });
});
