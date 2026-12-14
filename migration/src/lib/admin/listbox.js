// The keys of a list of options (Prompt 47's Today picker; Prompt 58's Select, admin/ui/Select.svelte): which row an arrow, Home or End moves
// to, and which row typing finds. Plain JS with no DOM; today-sessions.js passes both on under the names the Today picker has always used.

/**
 * The option a key moves to in an open list of `count` (arrows stop at the ends; Home, End); null for any other key or an empty list. `off`
 * says which rows cannot be chosen: they are stepped over, and a move that would end on one stays where it was.
 * @param {string} key @param {number} index @param {number} count @param {boolean[]} [off]
 */
export function listboxMove(key, index, count, off = []) {
  if (count < 1) return null;
  const seek = (from, step) => { let at = from; while (at >= 0 && at < count && off[at]) at += step; return at >= 0 && at < count ? at : index; };
  if (key === 'ArrowDown') return seek(Math.min(index + 1, count - 1), 1);
  if (key === 'ArrowUp') return seek(Math.max(index - 1, 0), -1);
  if (key === 'Home') return seek(0, 1);
  if (key === 'End') return seek(count - 1, -1);
  return null;
}

/**
 * Type-ahead: the next entry whose words start with `typed` (case ignored), wrapping; one letter looks from after `from` (so pressing it again
 * moves on), more letters from `from` itself. -1 when none does.
 * @param {string[]} labels @param {string} typed @param {number} from
 */
export function typeAheadIndex(labels, typed, from) {
  const query = typed.toLowerCase();
  const start = query.length === 1 ? from + 1 : Math.max(from, 0);
  for (let step = 0; step < labels.length; step += 1) {
    const at = (start + step + labels.length) % labels.length;
    if (labels[at].toLowerCase().startsWith(query)) return at;
  }
  return -1;
}
