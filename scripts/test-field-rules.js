// Prompt 58, Phase 1: the rules of the admin's own fields (the Select, the DatePicker and the TimeSelect of migration/src/admin/ui/), as plain
// JS with no DOM: a month's weeks, a day's words, the keys that move through a calendar, the limits, and the list of times.
// Run: node --test scripts/test-field-rules.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  WEEKDAYS, cellWords, clampDay, fieldDay, inRange, monthGrid, monthOf, monthWords, moveDay, shiftMonth, validDay,
} from '../migration/src/lib/admin/field-dates.js';
import { timeLabel, timeOptions } from '../migration/src/lib/admin/field-times.js';
import { listboxMove, typeAheadIndex } from '../migration/src/lib/admin/listbox.js';

const days = (weeks) => weeks.map((week) => week.map((cell) => (cell.inMonth ? cell.day : 0)));

describe('a month as the calendar draws it (Sunday first)', () => {
  it('December 2026 starts on a Tuesday and takes five weeks', () => {
    const weeks = monthGrid('2026-12');
    assert.equal(weeks.length, 5);
    assert.deepEqual(days(weeks)[0], [0, 0, 1, 2, 3, 4, 5]);
    assert.deepEqual(days(weeks)[4], [27, 28, 29, 30, 31, 0, 0]);
    assert.equal(weeks[0][2].iso, '2026-12-01');
    // The days before the first are November's, each with its own date.
    assert.deepEqual([weeks[0][0].iso, weeks[0][1].iso], ['2026-11-29', '2026-11-30']);
    assert.equal(weeks[4][6].iso, '2027-01-02');
  });

  it('a leap February has 29 days, a plain one 28, and February 2026 fits four weeks exactly', () => {
    assert.equal(monthGrid('2028-02').flat().filter((cell) => cell.inMonth).length, 29);
    assert.equal(monthGrid('2027-02').flat().filter((cell) => cell.inMonth).length, 28);
    assert.equal(monthGrid('2100-02').flat().filter((cell) => cell.inMonth).length, 28);
    assert.equal(monthGrid('2000-02').flat().filter((cell) => cell.inMonth).length, 29);
    const february = monthGrid('2026-02');
    assert.equal(february.length, 4);
    assert.deepEqual(days(february)[0], [1, 2, 3, 4, 5, 6, 7]);
  });

  it('a 31-day month that starts on a Saturday takes six weeks', () => {
    const weeks = monthGrid('2026-08');
    assert.equal(weeks.length, 6);
    assert.deepEqual(days(weeks)[0], [0, 0, 0, 0, 0, 0, 1]);
    assert.deepEqual(days(weeks)[5], [30, 31, 0, 0, 0, 0, 0]);
  });

  it('every week has seven days and the days run on without a gap', () => {
    for (const month of ['2026-01', '2026-02', '2026-03', '2026-10', '2026-11', '2027-01', '2028-02']) {
      const cells = monthGrid(month).flat();
      assert.equal(cells.length % 7, 0, month);
      cells.slice(1).forEach((cell, at) => assert.equal(moveDay(cells[at].iso, 'ArrowRight'), cell.iso, `${month} ${cell.iso}`));
    }
  });

  it('names the weekdays, Sunday first', () => {
    assert.deepEqual(WEEKDAYS.map((day) => day.short), ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
    assert.equal(WEEKDAYS[0].long, 'Sunday');
  });
});

describe('a day in words', () => {
  it('the field writes "10 Dec 2026", the calendar\'s head "December 2026", a day\'s name in full', () => {
    assert.equal(fieldDay('2026-12-10'), '10 Dec 2026');
    assert.equal(fieldDay('2026-03-01'), '1 Mar 2026');
    assert.equal(fieldDay(''), '');
    assert.equal(fieldDay('not a day'), '');
    assert.equal(monthWords('2026-12'), 'December 2026');
    assert.equal(cellWords('2026-12-10'), 'Thursday, 10 December 2026');
    assert.equal(monthOf('2026-12-10'), '2026-12');
  });

  it('knows a real day from a string that only looks like one', () => {
    assert.equal(validDay('2026-12-10'), true);
    assert.equal(validDay('2026-02-30'), false);
    assert.equal(validDay('2026-13-01'), false);
    assert.equal(validDay('2026-1-1'), false);
    assert.equal(validDay(''), false);
    assert.equal(validDay(null), false);
  });
});

describe('the keys of the calendar', () => {
  it('the arrows move a day or a week, across months and years', () => {
    assert.equal(moveDay('2026-12-10', 'ArrowLeft'), '2026-12-09');
    assert.equal(moveDay('2026-12-10', 'ArrowRight'), '2026-12-11');
    assert.equal(moveDay('2026-12-10', 'ArrowUp'), '2026-12-03');
    assert.equal(moveDay('2026-12-10', 'ArrowDown'), '2026-12-17');
    assert.equal(moveDay('2026-12-31', 'ArrowRight'), '2027-01-01');
    assert.equal(moveDay('2027-01-01', 'ArrowLeft'), '2026-12-31');
    assert.equal(moveDay('2028-02-28', 'ArrowRight'), '2028-02-29');
  });

  it('Home and End go to the week\'s Sunday and Saturday', () => {
    assert.equal(moveDay('2026-12-10', 'Home'), '2026-12-06');
    assert.equal(moveDay('2026-12-10', 'End'), '2026-12-12');
    assert.equal(moveDay('2026-12-06', 'Home'), '2026-12-06');
    assert.equal(moveDay('2026-12-01', 'Home'), '2026-11-29');
  });

  it('PageUp and PageDown move a month, with Shift a year, and a day a month lacks becomes its last', () => {
    assert.equal(moveDay('2026-12-10', 'PageUp'), '2026-11-10');
    assert.equal(moveDay('2026-12-10', 'PageDown'), '2027-01-10');
    assert.equal(moveDay('2026-01-31', 'PageDown'), '2026-02-28');
    assert.equal(moveDay('2028-01-31', 'PageDown'), '2028-02-29');
    assert.equal(moveDay('2026-03-31', 'PageUp'), '2026-02-28');
    assert.equal(moveDay('2026-10-31', 'PageDown'), '2026-11-30');
    assert.equal(moveDay('2026-12-10', 'PageUp', { shift: true }), '2025-12-10');
    assert.equal(moveDay('2028-02-29', 'PageDown', { shift: true }), '2029-02-28');
  });

  it('any other key moves nothing', () => {
    assert.equal(moveDay('2026-12-10', 'Enter'), null);
    assert.equal(moveDay('2026-12-10', 'a'), null);
  });

  it('shiftMonth moves the month the calendar shows', () => {
    assert.equal(shiftMonth('2026-12', 1), '2027-01');
    assert.equal(shiftMonth('2026-01', -1), '2025-12');
    assert.equal(shiftMonth('2026-06', 12), '2027-06');
  });
});

describe('the limits (min and max)', () => {
  it('a day is in range between them, ends included; an empty limit is none', () => {
    assert.equal(inRange('2026-12-10', '2026-12-10', '2026-12-31'), true);
    assert.equal(inRange('2026-12-31', '2026-12-10', '2026-12-31'), true);
    assert.equal(inRange('2026-12-09', '2026-12-10', '2026-12-31'), false);
    assert.equal(inRange('2027-01-01', '2026-12-10', '2026-12-31'), false);
    assert.equal(inRange('2020-01-01', '', ''), true);
    assert.equal(inRange('2020-01-01', '', '2026-01-01'), true);
    assert.equal(inRange('2030-01-01', '2026-01-01'), true);
  });

  it('a day outside them is brought to the nearer end', () => {
    assert.equal(clampDay('2026-12-01', '2026-12-10', '2026-12-31'), '2026-12-10');
    assert.equal(clampDay('2027-02-01', '2026-12-10', '2026-12-31'), '2026-12-31');
    assert.equal(clampDay('2026-12-15', '2026-12-10', '2026-12-31'), '2026-12-15');
    assert.equal(clampDay('2026-12-15'), '2026-12-15');
  });
});

describe('no time zone moves a day', () => {
  it('the same weeks, words and moves in Honolulu, Kolkata and Kiritimati as in UTC', () => {
    const script = `
      import { monthGrid, moveDay, fieldDay, cellWords } from './migration/src/lib/admin/field-dates.js';
      console.log(JSON.stringify([monthGrid('2026-03').flat().map((c) => c.iso), moveDay('2026-03-08', 'ArrowRight'), moveDay('2026-11-01', 'ArrowLeft'),
        moveDay('2026-01-31', 'PageDown'), fieldDay('2026-03-08'), cellWords('2026-11-01')]));`;
    const run = (zone) => execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: new URL('..', import.meta.url), env: { ...process.env, TZ: zone }, encoding: 'utf8' });
    const utc = run('UTC');
    assert.match(utc, /"2026-03-09","2026-10-31","2026-02-28","8 Mar 2026","Sunday, 1 November 2026"/);
    for (const zone of ['Pacific/Honolulu', 'Asia/Kolkata', 'Pacific/Kiritimati', 'America/Chicago']) assert.equal(run(zone), utc, zone);
  });
});

describe('the list of times', () => {
  it('a quarter of an hour a row, from midnight, written as people say them', () => {
    const all = timeOptions();
    assert.equal(all.length, 96);
    assert.deepEqual(all[0], { value: '00:00', label: '12:00 AM' });
    assert.deepEqual(all[1], { value: '00:15', label: '12:15 AM' });
    assert.deepEqual(all[38], { value: '09:30', label: '9:30 AM' });
    assert.deepEqual(all[48], { value: '12:00', label: '12:00 PM' });
    assert.deepEqual(all[95], { value: '23:45', label: '11:45 PM' });
    assert.equal(timeLabel('14:45'), '2:45 PM');
    assert.equal(timeLabel(''), '');
    assert.equal(timeLabel('25:00'), '');
  });

  it('another step is taken as asked', () => {
    assert.equal(timeOptions({ step: 30 }).length, 48);
    assert.equal(timeOptions({ step: 60 })[13].label, '1:00 PM');
  });

  it('a stored time that is on no row gets a row of its own, in its place', () => {
    const all = timeOptions({ value: '09:20' });
    assert.equal(all.length, 97);
    const at = all.findIndex((option) => option.value === '09:20');
    assert.deepEqual([all[at - 1].value, all[at].label, all[at + 1].value], ['09:15', '9:20 AM', '09:30']);
    assert.equal(timeOptions({ value: '09:30' }).length, 96);
    assert.equal(timeOptions({ value: 'soon' }).length, 96);
  });

  it('an end time\'s list holds only the times after the start', () => {
    const after = timeOptions({ after: '09:30' });
    assert.equal(after[0].value, '09:45');
    assert.equal(after.at(-1).value, '23:45');
    assert.equal(timeOptions({ after: '09:20' })[0].value, '09:30');
    // The stored end stays on show even when the start has moved past it: the form's own rule says what is wrong with it.
    assert.equal(timeOptions({ after: '10:00', value: '09:30' })[0].value, '09:30');
    assert.equal(timeOptions({ after: '' }).length, 96);
  });
});

describe('the keys of a list', () => {
  it('the arrows stop at the ends; Home and End', () => {
    assert.equal(listboxMove('ArrowDown', 0, 3), 1);
    assert.equal(listboxMove('ArrowDown', 2, 3), 2);
    assert.equal(listboxMove('ArrowUp', 0, 3), 0);
    assert.equal(listboxMove('Home', 2, 3), 0);
    assert.equal(listboxMove('End', 0, 3), 2);
    assert.equal(listboxMove('a', 0, 3), null);
    assert.equal(listboxMove('ArrowDown', 0, 0), null);
  });

  it('typing finds the next row that starts so, and a second press of a letter moves on', () => {
    const labels = ['Consumer', 'Energy', 'Financial Services', 'Government', 'Life Sciences', 'Technology'];
    assert.equal(typeAheadIndex(labels, 'g', -1), 3);
    assert.equal(typeAheadIndex(labels, 'fi', 0), 2);
    assert.equal(typeAheadIndex(['Kroger', 'Kmart', 'Acme'], 'k', 0), 1);
    assert.equal(typeAheadIndex(labels, 'z', 0), -1);
  });

  it('a row that cannot be chosen is stepped over', () => {
    const off = [false, true, false, true];
    assert.equal(listboxMove('ArrowDown', 0, 4, off), 2);
    assert.equal(listboxMove('ArrowUp', 2, 4, off), 0);
    assert.equal(listboxMove('End', 0, 4, off), 2);
    assert.equal(listboxMove('ArrowDown', 2, 4, off), 2);
    assert.equal(listboxMove('Home', 2, 4, [true, false, false, false]), 1);
  });
});

// Where an open list or calendar is drawn (admin/ui/floating.ts measures; this decides).
const { placePopover } = await import('../migration/src/lib/admin/popover-place.js');
const view = { width: 1024, height: 768 };

describe('where an open list or calendar is drawn', () => {
  it('a popover opens under its field, its left edge on the field\'s, 4 px away', () => {
    const at = placePopover({ anchor: { top: 100, bottom: 136, left: 40, right: 240 }, size: { width: 200, height: 300 }, viewport: view });
    assert.deepEqual(at, { top: 140, left: 40, maxHeight: 620, up: false });
  });

  it('with no room below it opens above the field, its foot 4 px over the field', () => {
    const at = placePopover({ anchor: { top: 600, bottom: 636, left: 40, right: 240 }, size: { width: 200, height: 300 }, viewport: view });
    assert.deepEqual(at, { top: 296, left: 40, maxHeight: 588, up: true });
  });

  it('too tall for either side: the roomier side, and its height is held to the room there (the list then scrolls)', () => {
    const low = placePopover({ anchor: { top: 300, bottom: 336, left: 40, right: 240 }, size: { width: 200, height: 900 }, viewport: view });
    assert.deepEqual(low, { top: 340, left: 40, maxHeight: 420, up: false });
    const high = placePopover({ anchor: { top: 500, bottom: 536, left: 40, right: 240 }, size: { width: 200, height: 900 }, viewport: view });
    assert.deepEqual(high, { top: 8, left: 40, maxHeight: 488, up: true });
  });

  it('it never runs past the window\'s right or left edge (8 px kept)', () => {
    const right = placePopover({ anchor: { top: 100, bottom: 136, left: 900, right: 1000 }, size: { width: 296, height: 300 }, viewport: view });
    assert.equal(right.left, 1024 - 296 - 8);
    const left = placePopover({ anchor: { top: 100, bottom: 136, left: -30, right: 90 }, size: { width: 296, height: 300 }, viewport: view });
    assert.equal(left.left, 8);
    const phone = placePopover({ anchor: { top: 100, bottom: 136, left: 20, right: 300 }, size: { width: 400, height: 300 }, viewport: { width: 320, height: 568 } });
    assert.equal(phone.left, 8);
  });
});

// Prompt 58, Phase 6: the guard that keeps Phase 2's work. A source scan of the admin's and Setup's components.
describe('the admin page and Setup use the page\'s own fields', () => {
  const SRC = path.join(import.meta.dirname, '..', 'migration', 'src');
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
  const NATIVE = /<select[\s>]|type=["'](?:date|time|datetime-local)["']/;

  it('no component of theirs draws the browser\'s own dropdown, date or time field', () => {
    const screens = ['admin', 'setup'].flatMap((folder) => walk(path.join(SRC, folder))).filter((file) => file.endsWith('.svelte'));
    assert.ok(screens.length > 50);
    const own = screens.filter((file) => NATIVE.test(readFileSync(file, 'utf8'))).map((file) => path.relative(SRC, file).split(path.sep).join('/'));
    assert.deepEqual(own, [], 'use Select, DatePicker or TimeSelect (migration/src/admin/ui/)');
  });

  it('the guard can fail: it knows a native field when it sees one', () => {
    for (const markup of ['<select id="a">', '<select>', '<input type="date" />', "<input type='time'>"]) assert.ok(NATIVE.test(markup), markup);
    for (const markup of ['<Select id="a" />', '<input type="text" />', 'a selection']) assert.ok(!NATIVE.test(markup), markup);
  });
});

// Prompt 63, Part C: the count badge on a calendar day and the day's spoken name with its count.
describe('a day\'s count in the calendar (Prompt 63, Part C)', async () => {
  const { countBadge, countedDayWords } = await import('../migration/src/lib/admin/field-dates.js');
  it('no badge for none; the figure up to 9; 9+ above', () => {
    assert.equal(countBadge(0), '');
    assert.equal(countBadge(undefined), '');
    assert.equal(countBadge(-1), '');
    assert.equal(countBadge(1), '1');
    assert.equal(countBadge(9), '9');
    assert.equal(countBadge(10), '9+');
    assert.equal(countBadge(42), '9+');
  });
  it('the cell is named by its day and, when it has one, its count in words (the badge itself is not read)', () => {
    const label = (n) => `${n} ${n === 1 ? 'session' : 'sessions'}`;
    assert.equal(countedDayWords('2026-12-09', 3, label), 'Wednesday, 9 December 2026, 3 sessions');
    assert.equal(countedDayWords('2026-12-09', 1, label), 'Wednesday, 9 December 2026, 1 session');
    assert.equal(countedDayWords('2026-12-09', 12, label), 'Wednesday, 9 December 2026, 12 sessions', 'the words say the true number, the badge 9+');
    assert.equal(countedDayWords('2026-12-09', 0, label), cellWords('2026-12-09'));
    assert.equal(countedDayWords('2026-12-09', 2), cellWords('2026-12-09'), 'no words without a countLabel');
  });
});
