// Prompt 68 (the owner, 16 Dec 2026): when a session may be planned. Nobody plans a visit in the past, so the Add and Edit session form
// (admin/ClientSessions.svelte, through lib/admin/session-plan.js's planProblems and editProblems) offers days from today (the browser's own
// calendar day, localDate(), never the UTC one) to two years ahead, and on today start times from the current quarter hour on. The admin page's
// write guard (lib/access/guard.js) refuses the same dates in the same words, as a backstop. Plain JS with no DOM (scripts/test-plan-limits.js).

// (fiscal-period.js's localDay is the same day as admin-today.js's localDate, without a cycle of imports through session-plan.js.)
import { localDay as localDate } from '../results/fiscal-period.js';
import { timeLabel } from './field-times.js';

/** How far ahead a session may be planned: a typo (2062) would plan a session in a far fiscal period. */
export const PLAN_AHEAD_YEARS = 2;

/** Why a day before today is refused (the data layer says the same). */
export const PAST_DATE = 'Choose today or a later date.';
/** Why a day past the limit is refused (the data layer says the same). */
export const TOO_FAR = `Choose a date within ${PLAN_AHEAD_YEARS} years.`;
/** Why a start time earlier than `time` is refused on today. @param {string} time HH:MM */
export const timeFromWords = (time) => `Choose a start time from ${timeLabel(time)} on, or another date.`;

/** The first day a session may be planned on: the local calendar day of `now`. @param {Date} [now] */
export const earliestDate = (now = new Date()) => localDate(now);

/** The last day: the same day PLAN_AHEAD_YEARS later (29 February moves to 1 March). @param {Date} [now] */
export const latestDate = (now = new Date()) => localDate(new Date(now.getFullYear() + PLAN_AHEAD_YEARS, now.getMonth(), now.getDate(), 12));

/**
 * The first start time on `date`: '' (no limit) on a later day; else the current quarter hour, floored ("4:20 PM" gives 4:15 PM, so that a
 * session may start now without waiting for the next one).
 * @param {string} date yyyy-mm-dd @param {Date} [now] @param {number} [step] minutes
 */
export function earliestTime(date, now = new Date(), step = 15) {
  if (date > earliestDate(now)) return '';
  const minutes = Math.floor((now.getHours() * 60 + now.getMinutes()) / step) * step;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/**
 * What the limits say about a day and a start time, by field: { date } outside today to two years ahead, else { startTime } before the
 * current quarter hour on today; {} when both may be planned. The form's other rules (a real day, a time at all) come first.
 * @param {{ date: string, startTime: string }} form @param {Date} [now]
 * @returns {{ date?: string, startTime?: string }}
 */
export function limitProblems({ date, startTime }, now = new Date()) {
  if (date < earliestDate(now)) return { date: PAST_DATE };
  if (date > latestDate(now)) return { date: TOO_FAR };
  const from = date === earliestDate(now) ? earliestTime(date, now) : '';
  return from && startTime < from ? { startTime: timeFromWords(from) } : {};
}
