// The fiscal period of a session (Prompt 21, Phase 3): the period of a date from the fiscal-year start month (PMSAppSettings.FiscalYearStartMonth),
// and a session's period as the screens show it. Plain JS with JSDoc and no DOM (scripts/test-sessions-plan.js). Results (the dashboard, the index,
// the session summary) and the client's page (lib/admin/session-plan.js, which passes these names on) read it: it sits in the lowest layer that
// needs it (Prompt 51, Phase B; it was written in session-plan.js until then).

/** The fiscal-year start month when the setting is empty: June (ASSUMED until the manager confirms it; PMSAppSettings.FiscalYearStartMonth). */
export const DEFAULT_FISCAL_START = 6;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const text = (value) => (typeof value === 'string' ? value.trim() : '');
/** A real calendar date written YYYY-MM-DD. */
const isDay = (value) => DAY_PATTERN.test(value ?? '') && new Date(`${value}T00:00:00Z`).toISOString?.().slice(0, 10) === value;
export const safeDay = (value) => { try { return isDay(value); } catch { return false; } };
/** The fiscal-year start month a setting gives: 1 to 12, else June. @param {unknown} month */
const startOf = (month) => (Number.isInteger(Number(month)) && Number(month) >= 1 && Number(month) <= 12 ? Number(month) : DEFAULT_FISCAL_START);

/**
 * The fiscal period of a day, like FY27-Q2: the year is the one the fiscal year ends in (a year that starts in January is the calendar year), and a
 * quarter is three months from the start month. '' for no date. ASSUMED: the firm names a fiscal year by the year it ends in (FY27 is June 2026 to
 * May 2027 with June as the start).
 * @param {string} date YYYY-MM-DD @param {unknown} [startMonth] PMSAppSettings.FiscalYearStartMonth
 */
export function periodOf(date, startMonth = DEFAULT_FISCAL_START) {
  if (!safeDay(String(date ?? '').slice(0, 10))) return '';
  const start = startOf(startMonth);
  const [year, month] = String(date).slice(0, 10).split('-').map(Number);
  const fiscalYear = start === 1 ? year : month >= start ? year + 1 : year;
  const quarter = Math.floor(((month - start + 12) % 12) / 3) + 1;
  return `FY${String(fiscalYear % 100).padStart(2, '0')}-Q${quarter}`;
}

/** A session's period as the screens show it: the one stored when it was planned, else its date's (a session made before version 6). */
export const periodLabel = (session, startMonth = DEFAULT_FISCAL_START) => text(session?.period) || periodOf(session?.date ?? '', startMonth);
