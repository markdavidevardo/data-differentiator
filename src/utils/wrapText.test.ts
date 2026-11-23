import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapText } from './wrapText.ts';

const measure = (s: string) => s.length;

test('wraps at spaces', () => {
  assert.deepEqual(wrapText('aaa bbb ccc', 7, measure), ['aaa bbb', 'ccc']);
});

test('breaks a word longer than the line', () => {
  const lines = wrapText('x'.repeat(25), 10, measure);
  assert.deepEqual(lines, ['x'.repeat(10), 'x'.repeat(10), 'xxxxx']);
});

test('keeps blank lines and short lines', () => {
  assert.deepEqual(wrapText('one\n\ntwo', 10, measure), ['one', '', 'two']);
});

test('long word after text starts on its own line', () => {
  assert.deepEqual(wrapText('hi ' + 'y'.repeat(12), 10, measure), ['hi', 'yyyyyyyyyy', 'yy']);
});

test('no line exceeds the width', () => {
  const text = 'see https://example.com/' + 'a'.repeat(80) + ' now';
  for (const line of wrapText(text, 20, measure)) assert.ok(line.length <= 20);
});
