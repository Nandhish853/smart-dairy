import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCouponDiscount, calculateNetProfit } from './promotions.js';

test('calculateCouponDiscount applies percentage cap and never goes negative', () => {
  const pct = calculateCouponDiscount(250, {
    code: 'KUPPAM20',
    discountType: 'PERCENT',
    discountValue: 20,
    minOrderAmount: 100,
    maxDiscountAmount: 40,
  });
  assert.equal(pct.discountAmount, 40);
  assert.equal(pct.finalTotal, 210);

  const fixed = calculateCouponDiscount(50, {
    code: 'FLAT100',
    discountType: 'FIXED',
    discountValue: 100,
    minOrderAmount: 0,
    maxDiscountAmount: null,
  });
  assert.equal(fixed.discountAmount, 50);
  assert.equal(fixed.finalTotal, 0);
});

test('calculateCouponDiscount blocks stacking with combo offers and checks min order', () => {
  assert.throws(
    () =>
      calculateCouponDiscount(
        200,
        {
          code: 'SAVE10',
          discountType: 'FIXED',
          discountValue: 10,
          minOrderAmount: 50,
          maxDiscountAmount: null,
        },
        true,
      ),
    /cannot be stacked/,
  );

  assert.throws(
    () =>
      calculateCouponDiscount(80, {
        code: 'MIN100',
        discountType: 'FIXED',
        discountValue: 10,
        minOrderAmount: 100,
        maxDiscountAmount: null,
      }),
    /Minimum order amount/,
  );
});

test('calculateNetProfit subtracts operating expenses from gross profit', () => {
  assert.equal(calculateNetProfit(1500, 450), 1050);
  assert.equal(calculateNetProfit(300, 500), -200);
});
