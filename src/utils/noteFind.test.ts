import test from 'node:test';
import assert from 'node:assert/strict';
import { findAll } from './noteFind.ts';

test('finds every match, ignoring case by default', () => {
  assert.deepEqual(findAll('Dairin dairin DAIRIN', 'dairin', false), [0, 7, 14]);
});

test('match case narrows results', () => {
  assert.deepEqual(findAll('Dairin dairin', 'dairin', true), [7]);
});

test('empty query and no match return nothing', () => {
  assert.deepEqual(findAll('abc', '', false), []);
  assert.deepEqual(findAll('abc', 'z', false), []);
});

test('matches do not overlap', () => {
  assert.deepEqual(findAll('aaaa', 'aa', false), [0, 2]);
});
