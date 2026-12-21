export interface CouponRule {
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calculates coupon discount on an eligible subtotal.
 * Never allows negative totals or discount exceeding subtotal.
 */
export function calculateCouponDiscount(
  eligibleSubtotal: number,
  coupon: CouponRule,
  hasComboApplied = false,
): { discountAmount: number; finalTotal: number } {
  if (hasComboApplied) {
    throw new Error('Coupons cannot be stacked with Combo Offers.');
  }
  if (eligibleSubtotal < 0) {
    throw new Error('Subtotal cannot be negative.');
  }
  if (eligibleSubtotal < coupon.minOrderAmount) {
    throw new Error(
      `Minimum order amount of ₹${coupon.minOrderAmount.toFixed(2)} is required for ${coupon.code}.`,
    );
  }

  let discount =
    coupon.discountType === 'PERCENT'
      ? (eligibleSubtotal * coupon.discountValue) / 100
      : coupon.discountValue;

  if (coupon.maxDiscountAmount !== null && discount > coupon.maxDiscountAmount) {
    discount = coupon.maxDiscountAmount;
  }

  // Cap strictly at subtotal so price can never go negative
  discount = Math.min(roundCurrency(discount), roundCurrency(eligibleSubtotal));
  const finalTotal = roundCurrency(eligibleSubtotal - discount);

  return { discountAmount: discount, finalTotal };
}

/**
 * Computes net business profit without confusing revenue and profit.
 */
export function calculateNetProfit(grossProfit: number, totalExpenses: number): number {
  return roundCurrency(grossProfit - totalExpenses);
}
