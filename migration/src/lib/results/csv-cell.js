// One CSV cell (Phase 7b; the guard widened in Phase 9a): the one rule that no cell of a file the app writes starts a formula in a spreadsheet.
// Plain JS, no DOM (scripts/test-leader-report.js, scripts/test-results-csv.js). The dashboard's CSV reads it here; the leader report's and the
// summary pack's through lib/exports/leader-report.js, which passes it on from lib/exports/leader-report-csv.js. It sits in the lowest layer
// that needs it (Prompt 51, Phase B; it was written in leader-report-csv.js until then).

// White space a spreadsheet ignores in front of a formula's sign: what \s matches, and the zero-width space (written as a number:
// the character itself does not show in an editor).
const BLANK = `[\\s${String.fromCharCode(0x200B)}]*`;
const FORMULA_AT_START = new RegExp(`^${BLANK}[=+\\-@]|^[\\t\\r]`);
const FORMULA_AFTER_SPLIT = new RegExp(`([;\\t])(?=${BLANK}[=+\\-@])`, 'g');

/**
 * One CSV cell. Text that would start a formula in a spreadsheet (= + - @, or a tab or carriage return) gets a leading
 * apostrophe, because names and comments come from the audience; a number stays a number. White space in front of the sign does
 * not get it through, and neither does a semicolon or a tab inside the text (a spreadsheet set to split on those would begin a new
 * cell there, whatever this file's own commas and quotes say): the sign after one gets the apostrophe too.
 * @param {unknown} value
 */
export function csvCell(value) {
  if (typeof value === 'number') return String(value);
  let text = String(value ?? '').replace(FORMULA_AFTER_SPLIT, "$1'");
  if (FORMULA_AT_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
