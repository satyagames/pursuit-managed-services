// The DatePicker's rules (Prompt 58, Phase 1; admin/ui/DatePicker.svelte): a month's weeks as the calendar draws them, a day's words, the keys
// that move through the days, and the limits a field may set. A day is a yyyy-mm-dd string, the value an <input type="date"> has, and every
// date is made at noon UTC (the rule of today-day.js), so no time zone moves a day. Plain JS with no DOM; reads nothing, keeps nothing.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The week's days as the calendar heads its columns, Sunday first. */
export const WEEKDAYS = Object.freeze(DAYS.map((long) => Object.freeze({ short: long.slice(0, 2), long })));

const dateOf = (iso) => new Date(`${iso}T12:00:00Z`);
const isoOf = (date) => date.toISOString().slice(0, 10);
const daysIn = (year, month) => new Date(Date.UTC(year, month, 0, 12)).getUTCDate();

/** Whether `value` is a real day written yyyy-mm-dd. @param {unknown} value */
export const validDay = (value) => typeof value === 'string' && DAY.test(value) && !Number.isNaN(dateOf(value).getTime()) && isoOf(dateOf(value)) === value;

/** "2026-12" of "2026-12-10". @param {string} iso */
export const monthOf = (iso) => String(iso).slice(0, 7);

/** "10 Dec 2026": a chosen day as the field writes it; '' for no day. @param {unknown} iso */
export const fieldDay = (iso) => (validDay(iso) ? `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${iso.slice(0, 4)}` : '');

/** "December 2026": the calendar's head. @param {string} month yyyy-mm */
export const monthWords = (month) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** "Thursday, 10 December 2026": a day's name for a screen reader. @param {string} iso */
export const cellWords = (iso) => `${DAYS[dateOf(iso).getUTCDay()]}, ${Number(iso.slice(8))} ${monthWords(iso)}`;

const addDays = (iso, days) => { const date = dateOf(iso); date.setUTCDate(date.getUTCDate() + days); return isoOf(date); };

/** The month `by` months from `month` (yyyy-mm). @param {string} month @param {number} by */
export function shiftMonth(month, by) {
  const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + by;
  return `${String(Math.floor(at / 12)).padStart(4, '0')}-${String((at % 12) + 1).padStart(2, '0')}`;
}

/** The same day `by` months on; a day that month lacks (the 31st) becomes its last. */
function addMonths(iso, by) {
  const month = shiftMonth(monthOf(iso), by);
  return `${month}-${String(Math.min(Number(iso.slice(8)), daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7))))).padStart(2, '0')}`;
}

/**
 * The weeks of a month, Sunday first, each of seven days; the days before the first and after the last are the neighbouring months' own
 * (inMonth false). Four to six weeks.
 * @param {string} month yyyy-mm @returns {{ iso: string, day: number, inMonth: boolean }[][]}
 */
export function monthGrid(month) {
  const first = `${month}-01`;
  const start = addDays(first, -dateOf(first).getUTCDay());
  const count = Math.ceil((dateOf(first).getUTCDay() + daysIn(Number(month.slice(0, 4)), Number(month.slice(5, 7)))) / 7);
  return Array.from({ length: count }, (_, week) => Array.from({ length: 7 }, (__, day) => {
    const iso = addDays(start, week * 7 + day);
    return { iso, day: Number(iso.slice(8)), inMonth: monthOf(iso) === month };
  }));
}

/**
 * The day a key moves to from `iso`: the arrows a day or a week, Home and End the week's Sunday and Saturday, PageUp and PageDown a month
 * (with Shift a year). null for any other key.
 * @param {string} iso @param {string} key @param {{ shift?: boolean }} [held]
 */
export function moveDay(iso, key, { shift = false } = {}) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[key];
  if (step) return addDays(iso, step);
  if (key === 'Home') return addDays(iso, -dateOf(iso).getUTCDay());
  if (key === 'End') return addDays(iso, 6 - dateOf(iso).getUTCDay());
  if (key === 'PageUp' || key === 'PageDown') return addMonths(iso, (key === 'PageUp' ? -1 : 1) * (shift ? 12 : 1));
  return null;
}

/** Whether a day is within the limits, ends included; an empty limit is none. @param {string} iso @param {string} [min] @param {string} [max] */
export const inRange = (iso, min = '', max = '') => (!min || iso >= min) && (!max || iso <= max);

/** The day itself, or the nearer limit when it is outside them. @param {string} iso @param {string} [min] @param {string} [max] */
export const clampDay = (iso, min = '', max = '') => (min && iso < min ? min : max && iso > max ? max : iso);

/** Prompt 63, Part C: a day's count badge in the calendar: nothing for none, the figure to 9, then "9+". @param {number | undefined} count */
export const countBadge = (count) => (!count || count < 1 ? '' : count > 9 ? '9+' : String(count));

/**
 * A calendar day's name with its count in words ("Wednesday, 9 December 2026, 3 sessions"), the badge itself being hidden from a screen reader.
 * @param {string} iso @param {number | undefined} count @param {((count: number) => string) | undefined} countLabel
 */
/**
 * (Prompt 68) Why a day outside `min` and `max` cannot be chosen, after its name in the calendar ('not available, before Wednesday, 16 December
 * 2026'); '' for a day in range. @param {string} iso @param {string} [min] @param {string} [max]
 */
export const offWords = (iso, min = '', max = '') => (min && iso < min ? `not available, before ${cellWords(min)}` : max && iso > max ? `not available, after ${cellWords(max)}` : '');

export const countedDayWords = (iso, count, countLabel) => (count && count > 0 && countLabel ? `${cellWords(iso)}, ${countLabel(count)}` : cellWords(iso));
