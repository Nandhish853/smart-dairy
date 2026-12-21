import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateProductMargin, lockOrderLine, slugify } from './pricing.js';

test('calculateProductMargin computes Milk ₹40 -> ₹55 margin accurately', () => {
  const m = calculateProductMargin(40, 55, null);
  assert.equal(m.effectiveSellingPrice, 55);
  assert.equal(m.grossMarginAmount, 15);
  assert.equal(m.grossMarginPercent, 27.27);
});

test('calculateProductMargin applies valid discount and rejects invalid discount', () => {
  const discounted = calculateProductMargin(30, 50, 45);
  assert.equal(discounted.effectiveSellingPrice, 45);
  assert.equal(discounted.grossMarginAmount, 15);

  assert.throws(() => calculateProductMargin(30, 50, 60), /Discount price/);
  assert.throws(() => calculateProductMargin(-5, 50, null), /negative/);
});

test('lockOrderLine computes immutable order totals and profit', () => {
  const line = lockOrderLine(40, 55, null, 2);
  assert.equal(line.lineTotal, 110);
  assert.equal(line.lineCost, 80);
  assert.equal(line.lineProfit, 30);
});

test('slugify formats names cleanly', () => {
  assert.equal(slugify('Fresh Cow Milk (1L)'), 'fresh-cow-milk-1l');
});
