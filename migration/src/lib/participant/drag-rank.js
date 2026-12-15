// Prompt 63, Part B: the rules of a ranked question as one ordered list the guest puts in order (pager/RankList.svelte). The list shows the
// ranked options first, in rank order, then the rest as written; a move (a drag, Move up or down, the keyboard) takes the whole list as the
// ranking, top choice first; a tap still ranks one at a time (pager-logic.js's toggleRank). The answer saved is unchanged: the option ids, every
// one once, top choice first. Here: the order, moving i to j (clamped), the keyboard's lift (Space), move (the arrows), drop (Space or Enter) and
// cancel (Escape, which restores), where a dragged row lands, and the polite words of each step. Plain JS, no DOM; reads nothing, keeps nothing.
// Tests: scripts/test-drag-rank.js.

/** An index kept inside a list of `count`. @param {number} index @param {number} count */
export const clampIndex = (index, count) => Math.max(0, Math.min(count - 1, index));

/**
 * The order the list shows: the ranked (still options, each once) in rank order, then the others as written.
 * @param {string[]} ids The options, as written. @param {string[]} ranked
 */
export function rankOrder(ids, ranked) {
  const first = [...new Set(ranked)].filter((id) => ids.includes(id));
  return [...first, ...ids.filter((id) => !first.includes(id))];
}

/** A copy of `list` with the item at `from` moved to `to` (clamped); a `from` outside the list changes nothing. @param {string[]} list */
export function moveItem(list, from, to) {
  const next = [...list];
  if (from < 0 || from >= list.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(clampIndex(to, list.length), 0, item);
  return next;
}

/** @typedef {{ start: string[], order: string[], at: number }} Lift */

/** The keyboard picks up the item at `index`. @param {string[]} order @param {number} index @returns {Lift} */
export const liftStart = (order, index) => ({ start: [...order], order: [...order], at: index });

/** The lifted item moves one place up (-1) or down (+1), stopping at the ends. @param {Lift} lift @param {number} by @returns {Lift} */
export function liftMove(lift, by) {
  const at = clampIndex(lift.at + by, lift.order.length);
  return { ...lift, order: moveItem(lift.order, lift.at, at), at };
}

/** Dropped: the order it reached. @param {Lift} lift */
export const liftDrop = (lift) => lift.order;

/** Cancelled: the order it started from. @param {Lift} lift */
export const liftCancel = (lift) => lift.start;

/** Where a dragged row lands: the other rows' middles above the pointer. @param {number} y @param {number[]} middles Top to bottom. */
export const slotFor = (y, middles) => middles.filter((middle) => middle < y).length;

const place = (at, count) => `position ${at + 1} of ${count}`;
/** @param {string} label @param {number} at @param {number} count */
export const liftWords = (label, at, count) => `${label} picked up, ${place(at, count)}. Use the arrow keys to move it, Space to drop, Escape to cancel.`;
/** @param {string} label @param {number} at @param {number} count */
export const moveWords = (label, at, count) => `Moved ${label} to ${place(at, count)}`;
/** @param {string} label @param {number} at @param {number} count */
export const dropWords = (label, at, count) => `${label} dropped at ${place(at, count)}`;
/** @param {string} label @param {number} at @param {number} count */
export const cancelWords = (label, at, count) => `Move cancelled. ${label} is back at ${place(at, count)}`;
