// Prompt 59: the geometry of the Results charts as the 11 Dec 2026 design draws them. Run: node --test scripts/test-chart-geometry.js
//
// A bar's length, a column's height and the place of the baseline tick are shares of their room, worked out in one place
// (lib/results/chart-geometry.js) from figures the models already hold: nothing here counts, and no share can leave its room.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { barShare, columnShares, latestIndex } from '../migration/src/lib/results/chart-geometry.js';

describe('the geometry of a chart (Prompt 59)', () => {
  it('a bar is its value over the top of its scale, as a share of 100, never under 0 or over 100', () => {
    assert.equal(barShare(75, 150), 50);
    assert.equal(barShare(100, 150).toFixed(2), '66.67', 'the baseline of 100 on a scale to 150');
    assert.equal(barShare(0, 150), 0);
    assert.equal(barShare(200, 150), 100);
    assert.equal(barShare(-5, 150), 0);
    assert.equal(barShare(null, 150), 0, 'not measured draws no bar');
    assert.equal(barShare(5, 0), 0, 'an empty scale draws no bar');
  });

  it('columns are shares of the tallest: the tallest fills its room, a zero is 0, and all zeros stay 0', () => {
    assert.deepEqual(columnShares([0, 1, 1, 4, 2]), [0, 25, 25, 100, 50]);
    assert.deepEqual(columnShares([0, 0]), [0, 0]);
    assert.deepEqual(columnShares([3, null, 6]), [50, 0, 100]);
    // Paired columns (Before and After) share one tallest, so the two sides can be compared by height.
    assert.deepEqual(columnShares([1, 3], 4), [25, 75]);
  });

  it('the latest of a run is the last one that has a figure', () => {
    assert.equal(latestIndex([{ index: 90 }, { index: 104 }, { index: null }], (row) => row.index), 1);
    assert.equal(latestIndex([{ index: null }], (row) => row.index), -1);
    assert.equal(latestIndex([], (row) => row.index), -1);
  });
});
