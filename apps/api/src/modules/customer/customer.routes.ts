import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../../middleware/auth.js';
import { lockOrderLine } from '../../utils/pricing.js';
import { calculateCouponDiscount } from '../../utils/promotions.js';
import {
  calculateSubscriptionEndDate,
  generateDeliveryDates,
  type WeekdayCode,
} from '../../utils/subscriptions.js';

export const customerRouter = Router();

customerRouter.use(requireAuth, requireRole('CUSTOMER'));

function ensureDb(res: import('express').Response): NonNullable<typeof pool> | null {
  if (!pool) {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_NOT_CONFIGURED',
        message: 'PostgreSQL DATABASE_URL is not configured yet.',
      },
    });
    return null;
  }
  return pool;
}

// --- ADDRESSES ---

customerRouter.get('/addresses', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT id, label, address_line1, address_line2, city, state, pincode, is_default, created_at
       FROM customer_addresses
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [req.user!.sub],
    );
    res.json({ success: true, data: { addresses: result.rows } });
  } catch (err) {
    console.error('Get addresses error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load addresses.' },
    });
  }
});

const addressSchema = z.object({
  label: z.string().trim().min(1).max(50).default('Home'),
  addressLine1: z.string().trim().min(5, 'Enter street / house details').max(255),
  addressLine2: z.string().trim().max(255).optional(),
  city: z.string().trim().min(2).max(100).default('Kuppam'),
  state: z.string().trim().min(2).max(100).default('Andhra Pradesh'),
  pincode: z.string().trim().regex(/^[0-9]{6}$/, 'Enter a valid 6-digit pincode'),
  isDefault: z.boolean().default(false),
});

customerRouter.post('/addresses', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid address.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    if (parsed.data.isDefault) {
      await client.query('UPDATE customer_addresses SET is_default = FALSE WHERE user_id = $1', [
        req.user!.sub,
      ]);
    }
    const inserted = await client.query(
      `INSERT INTO customer_addresses (user_id, label, address_line1, address_line2, city, state, pincode, is_default)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        req.user!.sub,
        parsed.data.label,
        parsed.data.addressLine1,
        parsed.data.addressLine2 || null,
        parsed.data.city,
        parsed.data.state,
        parsed.data.pincode,
        parsed.data.isDefault,
      ],
    );
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { address: inserted.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create address error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to save address.' },
    });
  } finally {
    client.release();
  }
});

customerRouter.delete('/addresses/:id', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const del = await db.query(
      'DELETE FROM customer_addresses WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user!.sub],
    );
    if (del.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Address not found.' },
      });
      return;
    }
    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    console.error('Delete address error:', err);
    res.status(409).json({
      success: false,
      error: {
        code: 'ADDRESS_IN_USE',
        message: 'Address is linked to an active subscription and cannot be deleted.',
      },
    });
  }
});

// --- PERSISTENT CART ---

customerRouter.get('/cart', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT ci.product_id, ci.quantity,
              p.name, p.unit_type, p.custom_unit_label, p.unit_quantity,
              p.selling_price, p.discount_price,
              COALESCE(p.discount_price, p.selling_price) AS effective_price,
              p.stock_quantity, p.status
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = $1
       ORDER BY ci.created_at ASC`,
      [req.user!.sub],
    );
    res.json({ success: true, data: { items: result.rows } });
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load cart.' },
    });
  }
});

const upsertCartSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().positive(),
});

customerRouter.put('/cart', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = upsertCartSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid cart item.' },
    });
    return;
  }

  try {
    const prod = await db.query<{ stock_quantity: string; status: string }>(
      'SELECT stock_quantity, status FROM products WHERE id = $1',
      [parsed.data.productId],
    );
    if (prod.rows.length === 0 || prod.rows[0].status !== 'ACTIVE') {
      res.status(400).json({
        success: false,
        error: { code: 'PRODUCT_UNAVAILABLE', message: 'Product is not currently available.' },
      });
      return;
    }

    const available = Number(prod.rows[0].stock_quantity);
    if (parsed.data.quantity > available) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INSUFFICIENT_STOCK',
          message: `Only ${available} units available in stock.`,
        },
      });
      return;
    }

    await db.query(
      `INSERT INTO cart_items (user_id, product_id, quantity)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, product_id)
       DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
      [req.user!.sub, parsed.data.productId, parsed.data.quantity],
    );

    res.json({ success: true, data: { updated: true } });
  } catch (err) {
    console.error('Update cart error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update cart.' },
    });
  }
});

customerRouter.delete('/cart/:productId', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    await db.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
      req.user!.sub,
      req.params.productId,
    ]);
    res.json({ success: true, data: { removed: true } });
  } catch (err) {
    console.error('Remove cart item error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to remove item.' },
    });
  }
});

// --- ORDERS & ATOMIC CHECKOUT ---

customerRouter.get('/orders', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const ordersRes = await db.query(
      `SELECT id, order_number, address_snapshot, payment_method, payment_status, upi_reference,
              order_status, subtotal, discount_total, delivery_fee, total_amount, created_at
       FROM orders
       WHERE customer_id = $1
       ORDER BY created_at DESC`,
      [req.user!.sub],
    );

    const orderIds = ordersRes.rows.map((o) => o.id as string);
    let itemsByOrder: Record<string, unknown[]> = {};
    if (orderIds.length > 0) {
      const itemsRes = await db.query(
        `SELECT order_id, product_id, product_name_snapshot, unit_snapshot, quantity,
                unit_effective_price, line_total
         FROM order_items
         WHERE order_id = ANY($1::uuid[])`,
        [orderIds],
      );
      itemsByOrder = itemsRes.rows.reduce<Record<string, unknown[]>>((acc, item) => {
        const key = String(item.order_id);
        acc[key] = acc[key] || [];
        acc[key].push(item);
        return acc;
      }, {});
    }

    const orders = ordersRes.rows.map((o) => ({
      ...o,
      items: itemsByOrder[String(o.id)] || [],
    }));

    res.json({ success: true, data: { orders } });
  } catch (err) {
    console.error('Get orders error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load orders.' },
    });
  }
});

const placeOrderSchema = z
  .object({
    addressId: z.string().uuid(),
    paymentMethod: z.enum(['COD', 'MANUAL_UPI']),
    upiReference: z.string().trim().max(120).optional(),
    couponCode: z.string().trim().max(40).toUpperCase().optional(),
    comboItems: z
      .array(
        z.object({
          comboId: z.string().uuid(),
          quantity: z.coerce.number().int().positive(),
        }),
      )
      .optional(),
    items: z
      .array(
        z.object({
          productId: z.string().uuid(),
          quantity: z.coerce.number().positive(),
        }),
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.paymentMethod === 'MANUAL_UPI' && (!data.upiReference || data.upiReference.length < 4)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please enter your UPI transaction reference number.',
        path: ['upiReference'],
      });
    }
  });

// POST /api/v1/customer/coupons/validate
customerRouter.post('/coupons/validate', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const schema = z.object({
    couponCode: z.string().trim().min(2).max(40).toUpperCase(),
    subtotal: z.coerce.number().min(0),
    hasCombo: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Enter a valid coupon code.' },
    });
    return;
  }

  try {
    const cRes = await db.query<{
      code: string;
      discount_type: 'PERCENT' | 'FIXED';
      discount_value: string;
      min_order_amount: string;
      max_discount_amount: string | null;
      start_date: Date;
      end_date: Date;
      max_redemptions: number | null;
      redemption_count: number;
      is_active: boolean;
    }>('SELECT * FROM coupons WHERE code = $1', [parsed.data.couponCode]);

    const coupon = cRes.rows[0];
    const now = new Date();
    if (
      !coupon ||
      !coupon.is_active ||
      new Date(coupon.start_date) > now ||
      new Date(coupon.end_date) < now ||
      (coupon.max_redemptions !== null && coupon.redemption_count >= coupon.max_redemptions)
    ) {
      res.status(404).json({
        success: false,
        error: { code: 'INVALID_COUPON', message: 'Coupon is invalid, expired, or fully redeemed.' },
      });
      return;
    }

    const result = calculateCouponDiscount(
      parsed.data.subtotal,
      {
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: Number(coupon.discount_value),
        minOrderAmount: Number(coupon.min_order_amount),
        maxDiscountAmount:
          coupon.max_discount_amount !== null ? Number(coupon.max_discount_amount) : null,
      },
      parsed.data.hasCombo,
    );

    res.json({ success: true, data: { couponCode: coupon.code, ...result } });
  } catch (err) {
    res.status(400).json({
      success: false,
      error: { code: 'COUPON_ERROR', message: (err as Error).message },
    });
  }
});

customerRouter.post('/orders', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = placeOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid checkout input.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    // 1. Verify customer owns the delivery address
    const addrRes = await client.query(
      `SELECT id, label, address_line1, address_line2, city, state, pincode
       FROM customer_addresses
       WHERE id = $1 AND user_id = $2`,
      [parsed.data.addressId, req.user!.sub],
    );

    if (addrRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'ADDRESS_NOT_FOUND', message: 'Selected delivery address was not found.' },
      });
      return;
    }

    // 2. Load items from request or persistent cart
    let requestedItems = parsed.data.items || [];
    const requestedCombos = parsed.data.comboItems || [];
    if (requestedItems.length === 0 && requestedCombos.length === 0) {
      const cartRes = await client.query<{ product_id: string; quantity: string }>(
        'SELECT product_id, quantity FROM cart_items WHERE user_id = $1',
        [req.user!.sub],
      );
      requestedItems = cartRes.rows.map((r) => ({
        productId: r.product_id,
        quantity: Number(r.quantity),
      }));
    }

    if (requestedItems.length === 0 && requestedCombos.length === 0) {
      await client.query('ROLLBACK');
      res.status(400).json({
        success: false,
        error: { code: 'EMPTY_CART', message: 'Your cart is empty.' },
      });
      return;
    }

    if (requestedCombos.length > 0 && parsed.data.couponCode) {
      await client.query('ROLLBACK');
      res.status(400).json({
        success: false,
        error: {
          code: 'DISCOUNT_STACKING_BLOCKED',
          message: 'Coupons cannot be stacked with Combo Offers.',
        },
      });
      return;
    }

    // 3. Validate & expand combos first
    const comboProductNeeds = new Map<string, number>();
    const comboSnapshots: Array<{
      comboId: string;
      title: string;
      quantity: number;
      offerPrice: number;
      items: Array<{ productId: string; quantity: number }>;
    }> = [];

    for (const cReq of requestedCombos) {
      const cRes = await client.query<{
        id: string;
        title: string;
        offer_price: string;
        start_date: Date;
        end_date: Date;
        max_redemptions: number | null;
        redemption_count: number;
        per_customer_limit: number | null;
        is_active: boolean;
      }>(`SELECT * FROM combo_offers WHERE id = $1 FOR UPDATE`, [cReq.comboId]);

      const combo = cRes.rows[0];
      const now = new Date();
      if (
        !combo ||
        !combo.is_active ||
        new Date(combo.start_date) > now ||
        new Date(combo.end_date) < now ||
        (combo.max_redemptions !== null &&
          combo.redemption_count + cReq.quantity > combo.max_redemptions)
      ) {
        await client.query('ROLLBACK');
        res.status(400).json({
          success: false,
          error: { code: 'COMBO_UNAVAILABLE', message: 'Combo offer is unavailable or expired.' },
        });
        return;
      }

      if (combo.per_customer_limit !== null) {
        const custCountRes = await client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM orders WHERE customer_id = $1 AND $2 = ANY(combo_ids) AND order_status != 'CANCELLED'`,
          [req.user!.sub, combo.id],
        );
        if (Number(custCountRes.rows[0].count) + cReq.quantity > combo.per_customer_limit) {
          await client.query('ROLLBACK');
          res.status(400).json({
            success: false,
            error: {
              code: 'COMBO_LIMIT_REACHED',
              message: `Customer limit reached for "${combo.title}".`,
            },
          });
          return;
        }
      }

      const cItemsRes = await client.query<{ product_id: string; quantity: string }>(
        'SELECT product_id, quantity FROM combo_offer_items WHERE combo_id = $1',
        [combo.id],
      );
      const expandedItems = cItemsRes.rows.map((r) => ({
        productId: r.product_id,
        quantity: Number(r.quantity) * cReq.quantity,
      }));
      for (const ei of expandedItems) {
        comboProductNeeds.set(ei.productId, (comboProductNeeds.get(ei.productId) || 0) + ei.quantity);
      }

      comboSnapshots.push({
        comboId: combo.id,
        title: combo.title,
        quantity: cReq.quantity,
        offerPrice: Number(combo.offer_price),
        items: expandedItems,
      });
    }

    // Merge regular items and combo component needs to lock all products cleanly in sorted order
    const regularMerged = new Map<string, number>();
    for (const item of requestedItems) {
      regularMerged.set(item.productId, (regularMerged.get(item.productId) || 0) + item.quantity);
    }

    const totalStockNeeded = new Map<string, number>(regularMerged);
    for (const [pid, qty] of comboProductNeeds.entries()) {
      totalStockNeeded.set(pid, (totalStockNeeded.get(pid) || 0) + qty);
    }
    const sortedProductIds = Array.from(totalStockNeeded.keys()).sort();

    // 4. Lock product rows & validate total required stock
    const productMap = new Map<
      string,
      {
        id: string;
        name: string;
        unitSnapshot: string;
        purchasePrice: number;
        sellingPrice: number;
        discountPrice: number | null;
        stockQuantity: number;
      }
    >();

    for (const productId of sortedProductIds) {
      const neededQty = totalStockNeeded.get(productId)!;
      const pRes = await client.query<{
        id: string;
        name: string;
        unit_type: string;
        custom_unit_label: string | null;
        unit_quantity: string;
        purchase_price: string;
        selling_price: string;
        discount_price: string | null;
        stock_quantity: string;
        status: string;
      }>(
        `SELECT id, name, unit_type, custom_unit_label, unit_quantity,
                purchase_price, selling_price, discount_price, stock_quantity, status
         FROM products WHERE id = $1 FOR UPDATE`,
        [productId],
      );

      if (pRes.rows.length === 0 || pRes.rows[0].status !== 'ACTIVE') {
        await client.query('ROLLBACK');
        res.status(400).json({
          success: false,
          error: {
            code: 'PRODUCT_UNAVAILABLE',
            message: 'One of the selected products is unavailable.',
          },
        });
        return;
      }

      const product = pRes.rows[0];
      const available = Number(product.stock_quantity);
      if (neededQty > available) {
        await client.query('ROLLBACK');
        res.status(409).json({
          success: false,
          error: {
            code: 'INSUFFICIENT_STOCK',
            message: `Insufficient stock for "${product.name}". Only ${available} left.`,
          },
        });
        return;
      }

      productMap.set(productId, {
        id: product.id,
        name: product.name,
        unitSnapshot: `${product.unit_quantity} ${product.custom_unit_label || product.unit_type}`,
        purchasePrice: Number(product.purchase_price),
        sellingPrice: Number(product.selling_price),
        discountPrice: product.discount_price !== null ? Number(product.discount_price) : null,
        stockQuantity: available,
      });
    }

    // 5. Compute locked order lines & totals
    const lockedLines: Array<{
      productId: string;
      name: string;
      unitSnapshot: string;
      quantity: number;
      unitPurchasePrice: number;
      unitSellingPrice: number;
      unitEffectivePrice: number;
      lineTotal: number;
      lineProfit: number;
    }> = [];

    let subtotal = 0;
    let totalCost = 0;

    for (const [productId, qty] of regularMerged.entries()) {
      const p = productMap.get(productId)!;
      const line = lockOrderLine(p.purchasePrice, p.sellingPrice, p.discountPrice, qty);
      lockedLines.push({
        productId,
        name: p.name,
        unitSnapshot: p.unitSnapshot,
        quantity: qty,
        unitPurchasePrice: line.unitPurchasePrice,
        unitSellingPrice: line.unitSellingPrice,
        unitEffectivePrice: line.unitEffectivePrice,
        lineTotal: line.lineTotal,
        lineProfit: line.lineProfit,
      });
      subtotal = Math.round((subtotal + line.lineTotal) * 100) / 100;
      totalCost = Math.round((totalCost + line.lineCost) * 100) / 100;
    }

    for (const cSnap of comboSnapshots) {
      let comboCost = 0;
      let comboNormal = 0;
      for (const ci of cSnap.items) {
        const p = productMap.get(ci.productId)!;
        comboCost += p.purchasePrice * ci.quantity;
        comboNormal += p.sellingPrice * ci.quantity;
      }
      const comboTotal = Math.round(cSnap.offerPrice * cSnap.quantity * 100) / 100;
      const roundedCost = Math.round(comboCost * 100) / 100;
      const comboProfit = Math.round((comboTotal - roundedCost) * 100) / 100;

      lockedLines.push({
        productId: cSnap.items[0].productId,
        name: `[Combo] ${cSnap.title}`,
        unitSnapshot: `Combo Bundle`,
        quantity: cSnap.quantity,
        unitPurchasePrice: Math.round((roundedCost / cSnap.quantity) * 100) / 100,
        unitSellingPrice: Math.round((comboNormal / cSnap.quantity) * 100) / 100,
        unitEffectivePrice: cSnap.offerPrice,
        lineTotal: comboTotal,
        lineProfit: comboProfit,
      });

      subtotal = Math.round((subtotal + comboTotal) * 100) / 100;
      totalCost = Math.round((totalCost + roundedCost) * 100) / 100;
    }

    // 6. Apply optional coupon (strictly validated on backend; never negative)
    let discountTotal = 0;
    let appliedCouponCode: string | null = null;
    if (parsed.data.couponCode) {
      const cRes = await client.query<{
        id: string;
        code: string;
        discount_type: 'PERCENT' | 'FIXED';
        discount_value: string;
        min_order_amount: string;
        max_discount_amount: string | null;
        start_date: Date;
        end_date: Date;
        max_redemptions: number | null;
        redemption_count: number;
        is_active: boolean;
      }>('SELECT * FROM coupons WHERE code = $1 FOR UPDATE', [parsed.data.couponCode]);

      const coupon = cRes.rows[0];
      const now = new Date();
      if (
        !coupon ||
        !coupon.is_active ||
        new Date(coupon.start_date) > now ||
        new Date(coupon.end_date) < now ||
        (coupon.max_redemptions !== null && coupon.redemption_count >= coupon.max_redemptions)
      ) {
        await client.query('ROLLBACK');
        res.status(400).json({
          success: false,
          error: { code: 'INVALID_COUPON', message: 'Coupon is invalid, expired, or exhausted.' },
        });
        return;
      }

      try {
        const calc = calculateCouponDiscount(
          subtotal,
          {
            code: coupon.code,
            discountType: coupon.discount_type,
            discountValue: Number(coupon.discount_value),
            minOrderAmount: Number(coupon.min_order_amount),
            maxDiscountAmount:
              coupon.max_discount_amount !== null ? Number(coupon.max_discount_amount) : null,
          },
          false,
        );
        discountTotal = calc.discountAmount;
        appliedCouponCode = coupon.code;
        await client.query('UPDATE coupons SET redemption_count = redemption_count + 1 WHERE id = $1', [
          coupon.id,
        ]);
      } catch (err) {
        await client.query('ROLLBACK');
        res.status(400).json({
          success: false,
          error: { code: 'COUPON_ERROR', message: (err as Error).message },
        });
        return;
      }
    }

    const totalAmount = Math.max(0, Math.round((subtotal - discountTotal) * 100) / 100);
    const grossProfit = Math.round((totalAmount - totalCost) * 100) / 100;

    const orderNumber = `SD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(
      1000 + Math.random() * 9000,
    )}`;

    const orderRes = await client.query<{ id: string }>(
      `INSERT INTO orders (
        order_number, customer_id, address_snapshot, payment_method, payment_status,
        upi_reference, order_status, subtotal, discount_total, delivery_fee,
        total_amount, total_cost, gross_profit, coupon_code, combo_ids
      )
      VALUES ($1,$2,$3,$4,'PENDING',$5,'PLACED',$6,$7,0,$8,$9,$10,$11,$12)
      RETURNING *`,
      [
        orderNumber,
        req.user!.sub,
        JSON.stringify(addrRes.rows[0]),
        parsed.data.paymentMethod,
        parsed.data.upiReference || null,
        subtotal,
        discountTotal,
        totalAmount,
        totalCost,
        grossProfit,
        appliedCouponCode,
        comboSnapshots.map((c) => c.comboId),
      ],
    );

    const orderId = orderRes.rows[0].id;

    for (const line of lockedLines) {
      await client.query(
        `INSERT INTO order_items (
          order_id, product_id, product_name_snapshot, unit_snapshot, quantity,
          unit_purchase_price, unit_selling_price, unit_effective_price, line_total, line_profit
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          orderId,
          line.productId,
          line.name,
          line.unitSnapshot,
          line.quantity,
          line.unitPurchasePrice,
          line.unitSellingPrice,
          line.unitEffectivePrice,
          line.lineTotal,
          line.lineProfit,
        ],
      );
    }

    for (const cSnap of comboSnapshots) {
      await client.query(
        'UPDATE combo_offers SET redemption_count = redemption_count + $1 WHERE id = $2',
        [cSnap.quantity, cSnap.comboId],
      );
    }

    for (const productId of sortedProductIds) {
      const neededQty = totalStockNeeded.get(productId)!;
      const p = productMap.get(productId)!;
      const newStock = Math.round((p.stockQuantity - neededQty) * 1000) / 1000;

      await client.query(
        `UPDATE products
         SET stock_quantity = $1::numeric,
             status = CASE WHEN $1::numeric = 0 THEN 'OUT_OF_STOCK' ELSE status END,
             updated_at = NOW()
         WHERE id = $2`,
        [newStock, productId],
      );

      await client.query(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity_delta, balance_after, notes, created_by)
         VALUES ($1, 'ORDER_DEDUCTION', $2, $3, $4, $5)`,
        [productId, -neededQty, newStock, `Order ${orderNumber}`, req.user!.sub],
      );
    }

    await client.query('DELETE FROM cart_items WHERE user_id = $1', [req.user!.sub]);
    await client.query('COMMIT');

    res.status(201).json({ success: true, data: { order: orderRes.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Place order error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'ORDER_FAILED', message: 'Could not place order. Please try again.' },
    });
  } finally {
    client.release();
  }
});

// --- SUBSCRIPTIONS ---

customerRouter.get('/subscriptions', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const subsRes = await db.query(
      `SELECT s.*, p.name AS product_name, p.unit_type, p.custom_unit_label, p.unit_quantity,
              ca.label AS address_label, ca.address_line1, ca.city
       FROM subscriptions s
       JOIN products p ON p.id = s.product_id
       JOIN customer_addresses ca ON ca.id = s.address_id
       WHERE s.customer_id = $1
       ORDER BY s.created_at DESC`,
      [req.user!.sub],
    );

    const subIds = subsRes.rows.map((s) => s.id as string);
    let deliveriesBySub: Record<string, unknown[]> = {};
    if (subIds.length > 0) {
      const delRes = await db.query(
        `SELECT id, subscription_id, scheduled_date, status
         FROM subscription_deliveries
         WHERE subscription_id = ANY($1::uuid[])
         ORDER BY scheduled_date ASC`,
        [subIds],
      );
      deliveriesBySub = delRes.rows.reduce<Record<string, unknown[]>>((acc, d) => {
        const key = String(d.subscription_id);
        acc[key] = acc[key] || [];
        acc[key].push(d);
        return acc;
      }, {});
    }

    const subscriptions = subsRes.rows.map((s) => ({
      ...s,
      deliveries: deliveriesBySub[String(s.id)] || [],
    }));

    res.json({ success: true, data: { subscriptions } });
  } catch (err) {
    console.error('Get subscriptions error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load subscriptions.' },
    });
  }
});

const createSubscriptionSchema = z.object({
  productId: z.string().uuid(),
  addressId: z.string().uuid(),
  planType: z.enum(['WEEKLY', 'BIWEEKLY', 'MONTHLY']),
  monthlyMode: z.enum(['THIRTY_DAYS', 'CALENDAR_MONTH']).default('THIRTY_DAYS'),
  deliveryPattern: z.enum(['EVERY_DAY', 'SELECTED_DAYS']),
  selectedDays: z.array(z.enum(['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'])).default([]),
  quantity: z.coerce.number().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Explicit consent is required to start a recurring subscription.' }),
  }),
});

customerRouter.post('/subscriptions', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createSubscriptionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid subscription details.',
      },
    });
    return;
  }

  const input = parsed.data;
  let endDate: string;
  let scheduledDates: string[];

  try {
    endDate = calculateSubscriptionEndDate(input.startDate, input.planType, input.monthlyMode);
    scheduledDates = generateDeliveryDates(
      input.startDate,
      endDate,
      input.deliveryPattern,
      input.selectedDays as WeekdayCode[],
    );
    if (scheduledDates.length === 0) {
      throw new Error('No delivery dates match the selected days.');
    }
  } catch (err) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_SCHEDULE', message: (err as Error).message },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const [addrRes, prodRes] = await Promise.all([
      client.query('SELECT id FROM customer_addresses WHERE id = $1 AND user_id = $2', [
        input.addressId,
        req.user!.sub,
      ]),
      client.query<{
        id: string;
        selling_price: string;
        discount_price: string | null;
        is_subscription_eligible: boolean;
        status: string;
      }>(
        `SELECT id, selling_price, discount_price, is_subscription_eligible, status
         FROM products WHERE id = $1`,
        [input.productId],
      ),
    ]);

    if (addrRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'ADDRESS_NOT_FOUND', message: 'Address not found.' },
      });
      return;
    }

    const product = prodRes.rows[0];
    if (!product || product.status === 'INACTIVE' || !product.is_subscription_eligible) {
      await client.query('ROLLBACK');
      res.status(400).json({
        success: false,
        error: {
          code: 'NOT_SUBSCRIPTION_ELIGIBLE',
          message: 'This product is not eligible for subscriptions.',
        },
      });
      return;
    }

    const lockedUnitPrice = Number(product.discount_price ?? product.selling_price);

    const subRes = await client.query<{ id: string }>(
      `INSERT INTO subscriptions (
        customer_id, product_id, address_id, plan_type, monthly_mode,
        delivery_pattern, selected_days, quantity, locked_unit_price,
        status, start_date, end_date, consent_accepted
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'ACTIVE',$10,$11,TRUE)
      RETURNING *`,
      [
        req.user!.sub,
        input.productId,
        input.addressId,
        input.planType,
        input.monthlyMode,
        input.deliveryPattern,
        input.selectedDays,
        input.quantity,
        lockedUnitPrice,
        input.startDate,
        endDate,
      ],
    );

    const subId = subRes.rows[0].id;

    for (const dateStr of scheduledDates) {
      await client.query(
        `INSERT INTO subscription_deliveries (subscription_id, scheduled_date, status)
         VALUES ($1, $2, 'SCHEDULED')
         ON CONFLICT (subscription_id, scheduled_date) DO NOTHING`,
        [subId, dateStr],
      );
    }

    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      data: {
        subscription: subRes.rows[0],
        scheduledCount: scheduledDates.length,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create subscription error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'SUBSCRIPTION_FAILED', message: 'Could not create subscription.' },
    });
  } finally {
    client.release();
  }
});

const subStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']),
});

customerRouter.patch('/subscriptions/:id/status', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = subStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid status.' },
    });
    return;
  }

  try {
    const updated = await db.query(
      `UPDATE subscriptions
       SET status = $1, updated_at = NOW()
       WHERE id = $2 AND customer_id = $3 AND status != 'CANCELLED'
       RETURNING *`,
      [parsed.data.status, req.params.id, req.user!.sub],
    );

    if (updated.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Active or paused subscription not found.' },
      });
      return;
    }

    res.json({ success: true, data: { subscription: updated.rows[0] } });
  } catch (err) {
    console.error('Update subscription status error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update subscription.' },
    });
  }
});

const skipDateSchema = z.object({
  deliveryId: z.string().uuid(),
});

customerRouter.post('/subscriptions/:id/skip', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = skipDateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid delivery ID.' },
    });
    return;
  }

  try {
    const updated = await db.query(
      `UPDATE subscription_deliveries sd
       SET status = 'SKIPPED'
       FROM subscriptions s
       WHERE sd.id = $1
         AND sd.subscription_id = s.id
         AND s.id = $2
         AND s.customer_id = $3
         AND sd.status = 'SCHEDULED'
       RETURNING sd.*`,
      [parsed.data.deliveryId, req.params.id, req.user!.sub],
    );

    if (updated.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Scheduled delivery not found.' },
      });
      return;
    }

    res.json({ success: true, data: { delivery: updated.rows[0] } });
  } catch (err) {
    console.error('Skip delivery error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not skip delivery.' },
    });
  }
});
