import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cleanNumberInput, formatPlain, formatValue } from './matcher.ts';

describe('formatValue', () => {
  it('adds commas and two decimals by default', () => {
    assert.equal(formatValue(1234567.5), '1,234,567.50');
    assert.equal(formatValue(-9876.543), '-9,876.54');
    assert.equal(formatValue(0), '0.00');
  });

  it('leaves commas out when grouping is off', () => {
    assert.equal(formatValue(1234567.5, { grouping: false }), '1234567.50');
  });
});

describe('formatPlain', () => {
  it('puts commas in the whole part only and keeps the decimals as they are', () => {
    assert.equal(formatPlain(1234567), '1,234,567');
    assert.equal(formatPlain(1234567.891234), '1,234,567.891234');
    assert.equal(formatPlain(-1000.5), '-1,000.5');
    assert.equal(formatPlain(0.123456), '0.123456');
    assert.equal(formatPlain(999), '999');
  });

  it('does not touch the number when grouping is off', () => {
    assert.equal(formatPlain(1234567.891, false), '1234567.891');
  });

  it('never groups the decimals', () => {
    assert.equal(formatPlain(1.234567), '1.234567');
  });
});

describe('cleanNumberInput', () => {
  it('ignores commas and treats unreadable input as zero', () => {
    assert.equal(cleanNumberInput('1,234.50'), 1234.5);
    assert.equal(cleanNumberInput(''), 0);
    assert.equal(cleanNumberInput('abc'), 0);
    assert.equal(cleanNumberInput(NaN), 0);
  });
});
