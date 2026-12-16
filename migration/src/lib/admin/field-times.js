// The TimeSelect's rules (Prompt 58, Phase 1; admin/ui/TimeSelect.svelte): the list of times a session may start or end at, a quarter of an
// hour apart, each written as people say it ("9:30 AM") with the HH:MM an <input type="time"> has as its value. Plain JS with no DOM.

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "9:30 AM" from "09:30"; '' for anything else. @param {unknown} value */
export function timeLabel(value) {
  const match = TIME.exec(String(value ?? ''));
  if (!match) return '';
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * The rows of the list: every `step` minutes of the day. `after` leaves only the times later than it (an end time's list, after the start);
 * (Prompt 68) `notBefore` only the times from it on (a start time on today, from the current quarter hour).
 * `value`, the time the field holds, always has a row, in its place: an older session at 9:20 keeps its time when its form is opened.
 * @param {{ step?: number, after?: string, notBefore?: string, value?: string }} [options] @returns {{ value: string, label: string }[]}
 */
export function timeOptions({ step = 15, after = '', notBefore = '', value = '' } = {}) {
  const times = [];
  for (let minute = 0; minute < 24 * 60; minute += step) times.push(`${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);
  const shown = times.filter((time) => !(TIME.test(after) && time <= after) && !(TIME.test(notBefore) && time < notBefore));
  if (TIME.test(value) && !shown.includes(value)) shown.push(value);
  return shown.sort().map((time) => ({ value: time, label: timeLabel(time) }));
}
