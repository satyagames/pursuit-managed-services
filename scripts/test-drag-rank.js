// Prompt 63, Part B: Straight Talk is drag to rank. The rules of migration/src/lib/participant/drag-rank.js (plain JS, no DOM): the order the
// list shows (the ranked first, in rank order, then the rest as written), moving an item from i to j (clamped), the keyboard's lift, move, drop
// and cancel (cancel restores), where a dragged row lands, and the polite words each step says. The answer a reorder makes is the answer the
// ranked screen has always saved: every option once, top choice first; the tally counts it as it counts a tapped one.
// Run: node --test scripts/test-drag-rank.js (also part of npm test)

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampIndex, dropWords, liftCancel, liftDrop, liftMove, liftStart, liftWords, moveItem, moveWords, rankOrder, cancelWords, slotFor,
} from '../migration/src/lib/participant/drag-rank.js';
import { isAnswerComplete, normalizeAnswer, toggleRank } from '../migration/src/lib/participant/pager-logic.js';
import { buildResults } from '../migration/src/lib/results/results-tally.js';

const ids = ['cost', 'tech', 'process', 'cx', 'talent'];

describe('the order the list shows', () => {
  it('nothing ranked: the options as written', () => {
    assert.deepEqual(rankOrder(ids, []), ids);
  });
  it('the ranked first, in rank order, then the rest as written', () => {
    assert.deepEqual(rankOrder(ids, ['cx', 'cost']), ['cx', 'cost', 'tech', 'process', 'talent']);
  });
  it('a ranked id that is no longer an option is dropped; a duplicate counts once', () => {
    assert.deepEqual(rankOrder(ids, ['gone', 'tech', 'tech']), ['tech', 'cost', 'process', 'cx', 'talent']);
  });
});

describe('move item i to j', () => {
  it('down and up, the rest keeping their order', () => {
    assert.deepEqual(moveItem(ids, 0, 2), ['tech', 'process', 'cost', 'cx', 'talent']);
    assert.deepEqual(moveItem(ids, 4, 0), ['talent', 'cost', 'tech', 'process', 'cx']);
    assert.deepEqual(moveItem(ids, 3, 3), ids, 'to its own place: unchanged');
  });
  it('clamps a target past either end, and never loses or doubles an item', () => {
    assert.deepEqual(moveItem(ids, 1, -4), ['tech', 'cost', 'process', 'cx', 'talent']);
    assert.deepEqual(moveItem(ids, 1, 99), ['cost', 'process', 'cx', 'talent', 'tech']);
    for (let from = 0; from < ids.length; from += 1) {
      for (let to = -2; to < ids.length + 2; to += 1) assert.deepEqual([...moveItem(ids, from, to)].sort(), [...ids].sort());
    }
  });
  it('a source outside the list changes nothing; the list given is never changed', () => {
    const list = [...ids];
    assert.deepEqual(moveItem(list, 7, 0), ids);
    moveItem(list, 0, 4);
    assert.deepEqual(list, ids);
  });
  it('clampIndex', () => {
    assert.equal(clampIndex(-1, 5), 0);
    assert.equal(clampIndex(9, 5), 4);
    assert.equal(clampIndex(2, 5), 2);
    assert.equal(clampIndex(3, 0), 0);
  });
});

describe('the keyboard: Space lifts, the arrows move, Space or Enter drops, Escape cancels', () => {
  it('lift, move twice, drop', () => {
    let lift = liftStart(ids, 0);
    assert.equal(lift.at, 0);
    lift = liftMove(lift, 1);
    lift = liftMove(lift, 1);
    assert.equal(lift.at, 2);
    assert.deepEqual(liftDrop(lift), ['tech', 'process', 'cost', 'cx', 'talent']);
  });
  it('moves stop at the ends', () => {
    let lift = liftStart(ids, 1);
    for (let i = 0; i < 6; i += 1) lift = liftMove(lift, -1);
    assert.equal(lift.at, 0);
    for (let i = 0; i < 9; i += 1) lift = liftMove(lift, 1);
    assert.equal(lift.at, 4);
    assert.deepEqual(liftDrop(lift), ['cost', 'process', 'cx', 'talent', 'tech']);
  });
  it('cancel restores the order it started from, whatever moved', () => {
    let lift = liftStart(ids, 2);
    lift = liftMove(liftMove(lift, -1), -1);
    assert.deepEqual(lift.order, ['process', 'cost', 'tech', 'cx', 'talent']);
    assert.deepEqual(liftCancel(lift), ids);
  });
});

describe('where a dragged row lands', () => {
  // The other rows' middles, top to bottom (the dragged row left out): a pointer above the first is place 0, below the last is the end.
  const middles = [20, 76, 132, 188];
  it('counts the middles above the pointer', () => {
    assert.equal(slotFor(0, middles), 0);
    assert.equal(slotFor(21, middles), 1);
    assert.equal(slotFor(131, middles), 2);
    assert.equal(slotFor(500, middles), 4);
  });
});

describe('what a screen reader hears, politely', () => {
  it('each step names the option and its place', () => {
    assert.equal(liftWords('Cost', 0, 5), 'Cost picked up, position 1 of 5. Use the arrow keys to move it, Space to drop, Escape to cancel.');
    assert.equal(moveWords('Cost', 1, 5), 'Moved Cost to position 2 of 5');
    assert.equal(dropWords('Cost', 1, 5), 'Cost dropped at position 2 of 5');
    assert.equal(cancelWords('Cost', 0, 5), 'Move cancelled. Cost is back at position 1 of 5');
  });
});

describe('the answer a reorder makes is the ranked answer the screen always saved', () => {
  const question = { id: 'q', type: 'ranked-voting', prompt: 'Rank', options: ids.map((id) => ({ id, label: id, correct: null })) };
  it('a reordered list is complete and saved as it is: every option once, top choice first', () => {
    const order = liftDrop(liftMove(liftStart(rankOrder(ids, []), 3), -3));
    assert.deepEqual(order, ['cx', 'cost', 'tech', 'process', 'talent']);
    assert.equal(isAnswerComplete(question, order), true);
    assert.deepEqual(normalizeAnswer(question, order), order);
  });
  it('the same order tapped and dragged is the same answer, and the tally counts both alike', () => {
    let tapped = [];
    for (const id of ['cx', 'cost', 'tech', 'process', 'talent']) tapped = toggleRank(tapped, id);
    const dragged = moveItem(ids, 3, 0);
    assert.deepEqual(dragged, tapped);
    const tally = (answer) => buildResults({
      session: { id: 's', sectionIds: ['sec'] }, tracks: [{ id: 't' }], sections: [{ id: 'sec', title: 'Straight Talk', questionIds: ['q'], enabled: true }],
      questions: [{ id: 'q', sectionId: 'sec', type: 'ranked-voting', prompt: 'Rank', optionIds: ids }],
      options: ids.map((id) => ({ id, questionId: 'q', label: id })),
      answers: [{ trackId: 't', questionId: 'q', answer, firstAnswer: answer }],
    });
    assert.deepEqual(tally(dragged), tally(tapped));
  });
});
