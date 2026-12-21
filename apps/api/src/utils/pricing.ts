export interface MarginSummary {
  purchasePrice: number;
  sellingPrice: number;
  discountPrice: number | null;
  effectiveSellingPrice: number;
  grossMarginAmount: number;
  grossMarginPercent: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes effective selling price and expected gross margin for a product.
 * Rejects negative prices or discount prices higher than the selling price.
 */
export function calculateProductMargin(
  purchasePrice: number,
  sellingPrice: number,
  discountPrice: number | null = null,
): MarginSummary {
  if (purchasePrice < 0 || sellingPrice < 0) {
    throw new Error('Prices cannot be negative.');
  }
  if (discountPrice !== null && (discountPrice < 0 || discountPrice > sellingPrice)) {
    throw new Error('Discount price must be between 0 and the selling price.');
  }

  const effectiveSellingPrice = discountPrice !== null ? discountPrice : sellingPrice;
  const grossMarginAmount = roundCurrency(effectiveSellingPrice - purchasePrice);
  const grossMarginPercent =
    effectiveSellingPrice > 0
      ? roundCurrency((grossMarginAmount / effectiveSellingPrice) * 100)
      : 0;

  return {
    purchasePrice: roundCurrency(purchasePrice),
    sellingPrice: roundCurrency(sellingPrice),
    discountPrice: discountPrice !== null ? roundCurrency(discountPrice) : null,
    effectiveSellingPrice: roundCurrency(effectiveSellingPrice),
    grossMarginAmount,
    grossMarginPercent,
  };
}

/**
 * Creates an immutable price snapshot for an order line item.
 */
export function lockOrderLine(
  purchasePrice: number,
  sellingPrice: number,
  discountPrice: number | null,
  quantity: number,
) {
  if (quantity <= 0) {
    throw new Error('Quantity must be greater than zero.');
  }
  const margin = calculateProductMargin(purchasePrice, sellingPrice, discountPrice);
  const lineTotal = roundCurrency(margin.effectiveSellingPrice * quantity);
  const lineCost = roundCurrency(margin.purchasePrice * quantity);
  const lineProfit = roundCurrency(lineTotal - lineCost);

  return {
    unitPurchasePrice: margin.purchasePrice,
    unitSellingPrice: margin.sellingPrice,
    unitEffectivePrice: margin.effectiveSellingPrice,
    lineTotal,
    lineCost,
    lineProfit,
  };
}

/**
 * Generates a URL-safe slug from a category or product name.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
