// Prompt 46: soft line endings on the admin page, the words' half (the look's half is styles/admin/text.css). nb() puts non-breaking spaces
// where a line must not break: after a number ("5 questions", "300 KB"), before a number that follows a word ("Page 1", "of 16") and around the
// sign of a size ("390 × 844 px"), so a number never ends a line apart from its unit, and a date or a size stays whole. A space after
// punctuation stays breakable ("Kroger, 4 Dec 2026"). The view modules and screens call it on words they show; it is never typed by hand in
// markup, and never used for words that are stored, exported or compared (a CSV keeps plain spaces). toLines() turns PageHead's and Lines'
// `lines` (an array of sentences, or one string with \n between them) into the sentences, empty ones dropped. Plain JS, no DOM
// (scripts/test-text-wrap.js).

/** The non-breaking space nb() puts in. */
export const NBSP = '\u00a0';

/**
 * The words with non-breaking spaces where a number and what it counts, a date or a size must stay on one line. Nothing visible changes.
 * @param {unknown} text
 */
export function nb(text) {
  if (text === null || text === undefined) return '';
  return String(text).replace(/(?<=\d) (?=\S)|(?<=\p{L}) (?=\d)|(?<=×) (?=\S)/gu, NBSP);
}

/**
 * The sentences of a `lines` prop: an array as it is, a string split at \n; blank ones dropped.
 * @param {string | readonly string[] | null | undefined} lines
 * @returns {string[]}
 */
export function toLines(lines) {
  if (lines === null || lines === undefined) return [];
  const all = typeof lines === 'string' ? lines.split('\n') : [...lines];
  return all.map((line) => String(line ?? '').trim()).filter(Boolean);
}
