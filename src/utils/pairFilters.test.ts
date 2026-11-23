import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isPairMarked, isZeroValuePair, pairEntryIds, pruneMarks, toggleMarks } from './pairFilters.ts';
import type { DataEntry, MatchedPair } from './matcher.ts';

const entry = (id: string, contribution: number): DataEntry => ({ id, name: id, contribution });
const pair = (a?: DataEntry, b?: DataEntry) => ({ id: 'p', row1Record: a, row2Record: b }) as MatchedPair;

describe('isZeroValuePair', () => {
  it('is true when every value present is zero', () => {
    assert.equal(isZeroValuePair(pair(entry('a', 0), entry('b', 0))), true);
    assert.equal(isZeroValuePair(pair(entry('a', 0))), true);
    assert.equal(isZeroValuePair(pair(undefined, entry('b', 0))), true);
  });

  it('is false when any value is not zero', () => {
    assert.equal(isZeroValuePair(pair(entry('a', 0), entry('b', 5))), false);
    assert.equal(isZeroValuePair(pair(entry('a', -3))), false);
  });

  it('treats a missing number as zero', () => {
    assert.equal(isZeroValuePair(pair(entry('a', NaN))), true);
  });
});

describe('marks', () => {
  it('finds a marked row through either of its entries', () => {
    const row = pair(entry('a', 1), entry('b', 2));
    assert.deepEqual(pairEntryIds(row), ['a', 'b']);
    assert.equal(isPairMarked(row, new Set(['b'])), true);
    assert.equal(isPairMarked(row, new Set(['x'])), false);
  });

  it('marks, then unmarks the whole row', () => {
    const marked = toggleMarks([], ['a', 'b']);
    assert.deepEqual(marked, ['a', 'b']);
    assert.deepEqual(toggleMarks(marked, ['a', 'b']), []);
  });

  it('unmarks both entries when only one of them was marked', () => {
    assert.deepEqual(toggleMarks(['a'], ['a', 'b']), []);
  });

  it('drops marks of entries that were deleted', () => {
    assert.deepEqual(pruneMarks(['a', 'gone'], [entry('a', 1)], []), ['a']);
  });
});
