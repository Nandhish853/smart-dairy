import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../../middleware/auth.js';
import { hashPassword } from '../../utils/auth.js';
import { calculateProductMargin, slugify } from '../../utils/pricing.js';
import { calculateNetProfit } from '../../utils/promotions.js';

export const adminRouter = Router();

// Every admin route requires authenticated ADMIN or SUPER_ADMIN
adminRouter.use(requireAuth, requireRole('ADMIN', 'SUPER_ADMIN'));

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

async function writeAuditLog(
  client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  req: AuthenticatedRequest,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown>,
) {
  await client.query(
    `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [req.user?.sub || null, req.user?.role || null, action, entityType, entityId, JSON.stringify(metadata)],
  );
}

// GET /api/v1/admin/overview
adminRouter.get('/overview', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const [usersRes, farmersRes, productsRes, ordersRes] = await Promise.all([
      db.query<{ role: string; count: string }>(
        `SELECT role, COUNT(*)::text AS count FROM users GROUP BY role`,
      ),
      db.query<{ verification_status: string; count: string }>(
        `SELECT verification_status, COUNT(*)::text AS count FROM farmer_profiles GROUP BY verification_status`,
      ),
      db.query<{ total: string; low_stock: string }>(
        `SELECT COUNT(*)::text AS total,
                COUNT(*) FILTER (WHERE stock_quantity <= low_stock_threshold)::text AS low_stock
         FROM products`,
      ),
      db.query<{ total_orders: string; revenue: string; gross_profit: string }>(
        `SELECT COUNT(*)::text AS total_orders,
                COALESCE(SUM(total_amount) FILTER (WHERE order_status != 'CANCELLED'), 0)::text AS revenue,
                COALESCE(SUM(gross_profit) FILTER (WHERE order_status != 'CANCELLED'), 0)::text AS gross_profit
         FROM orders`,
      ),
    ]);

    res.json({
      success: true,
      data: {
        usersByRole: usersRes.rows,
        farmersByStatus: farmersRes.rows,
        products: productsRes.rows[0] || { total: '0', low_stock: '0' },
        orders: ordersRes.rows[0] || { total_orders: '0', revenue: '0', gross_profit: '0' },
      },
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load admin overview.' },
    });
  }
});

// GET /api/v1/admin/farmers
adminRouter.get('/farmers', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.preferred_language, u.created_at,
              fp.farm_name, fp.farm_location, fp.city, fp.state, fp.verification_status, fp.notes
       FROM users u
       JOIN farmer_profiles fp ON fp.user_id = u.id
       WHERE u.role = 'FARMER'
       ORDER BY u.created_at DESC`,
    );
    res.json({ success: true, data: { farmers: result.rows } });
  } catch (err) {
    console.error('List farmers error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to list farmers.' },
    });
  }
});

// PATCH /api/v1/admin/farmers/:userId/verification
const verifyFarmerSchema = z.object({
  verificationStatus: z.enum(['APPROVED', 'REJECTED', 'PENDING']),
  notes: z.string().trim().max(500).optional(),
});

adminRouter.patch('/farmers/:userId/verification', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = verifyFarmerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid input.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE farmer_profiles
       SET verification_status = $1, notes = COALESCE($2, notes), updated_at = NOW()
       WHERE user_id = $3
       RETURNING user_id, farm_name, verification_status`,
      [parsed.data.verificationStatus, parsed.data.notes || null, req.params.userId],
    );

    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'FARMER_NOT_FOUND', message: 'Farmer profile not found.' },
      });
      return;
    }

    await writeAuditLog(client, req, 'FARMER_VERIFICATION_UPDATED', 'farmer', String(req.params.userId), {
      verificationStatus: parsed.data.verificationStatus,
      notes: parsed.data.notes,
    });

    await client.query('COMMIT');
    res.json({ success: true, data: { farmer: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Verify farmer error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not update farmer verification.' },
    });
  } finally {
    client.release();
  }
});

// GET /api/v1/admin/categories
adminRouter.get('/categories', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT id, name, slug, description, parent_id, is_active, sort_order, created_at
       FROM categories
       ORDER BY sort_order ASC, name ASC`,
    );
    res.json({ success: true, data: { categories: result.rows } });
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load categories.' },
    });
  }
});

// POST /api/v1/admin/categories
const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  parentId: z.string().uuid().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

adminRouter.post('/categories', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createCategorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid category.' },
    });
    return;
  }

  const slug = slugify(parsed.data.name);
  const client = await db.connect();

  try {
    await client.query('BEGIN');
    const created = await client.query<{ id: string }>(
      `INSERT INTO categories (name, slug, description, parent_id, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, slug, description, parent_id, is_active, sort_order`,
      [
        parsed.data.name,
        slug,
        parsed.data.description || null,
        parsed.data.parentId || null,
        parsed.data.sortOrder,
      ],
    );

    await writeAuditLog(client, req, 'CATEGORY_CREATED', 'category', created.rows[0].id, {
      name: parsed.data.name,
      slug,
    });

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { category: created.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create category error:', err);
    res.status(400).json({
      success: false,
      error: { code: 'CATEGORY_CREATE_FAILED', message: 'Could not create category (duplicate name?).' },
    });
  } finally {
    client.release();
  }
});

// GET /api/v1/admin/products
adminRouter.get('/products', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT p.*, c.name AS category_name, u.full_name AS farmer_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN users u ON u.id = p.supplier_farmer_id
       ORDER BY p.created_at DESC`,
    );

    const products = result.rows.map((row) => ({
      ...row,
      margin: calculateProductMargin(
        Number(row.purchase_price),
        Number(row.selling_price),
        row.discount_price !== null ? Number(row.discount_price) : null,
      ),
    }));

    res.json({ success: true, data: { products } });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load products.' },
    });
  }
});

// POST /api/v1/admin/products
const createProductSchema = z.object({
  categoryId: z.string().uuid(),
  supplierFarmerId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1000).optional(),
  unitType: z.enum(['kg', 'g', 'L', 'ml', 'pieces', 'bundles', 'packets', 'custom']),
  customUnitLabel: z.string().trim().max(40).optional(),
  unitQuantity: z.coerce.number().positive().default(1),
  purchasePrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  discountPrice: z.coerce.number().min(0).nullable().optional(),
  stockQuantity: z.coerce.number().min(0).default(0),
  lowStockThreshold: z.coerce.number().min(0).default(5),
  isSubscriptionEligible: z.boolean().default(true),
});

adminRouter.post('/products', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid product.' },
    });
    return;
  }

  const input = parsed.data;
  try {
    calculateProductMargin(input.purchasePrice, input.sellingPrice, input.discountPrice ?? null);
  } catch (err) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_PRICING', message: (err as Error).message },
    });
    return;
  }

  const slug = `${slugify(input.name)}-${Date.now().toString(36)}`;
  const status = input.stockQuantity > 0 ? 'ACTIVE' : 'OUT_OF_STOCK';
  const client = await db.connect();

  try {
    await client.query('BEGIN');
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO products (
        category_id, supplier_farmer_id, name, slug, description,
        unit_type, custom_unit_label, unit_quantity,
        purchase_price, selling_price, discount_price,
        stock_quantity, low_stock_threshold, is_subscription_eligible, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING *`,
      [
        input.categoryId,
        input.supplierFarmerId || null,
        input.name,
        slug,
        input.description || null,
        input.unitType,
        input.customUnitLabel || null,
        input.unitQuantity,
        input.purchasePrice,
        input.sellingPrice,
        input.discountPrice ?? null,
        input.stockQuantity,
        input.lowStockThreshold,
        input.isSubscriptionEligible,
        status,
      ],
    );

    const productId = inserted.rows[0].id;

    if (input.stockQuantity > 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity_delta, balance_after, notes, created_by)
         VALUES ($1, 'RESTOCK', $2, $2, 'Initial product stock', $3)`,
        [productId, input.stockQuantity, req.user?.sub || null],
      );
    }

    await writeAuditLog(client, req, 'PRODUCT_CREATED', 'product', productId, {
      name: input.name,
      purchasePrice: input.purchasePrice,
      sellingPrice: input.sellingPrice,
    });

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { product: inserted.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create product error:', err);
    res.status(400).json({
      success: false,
      error: { code: 'PRODUCT_CREATE_FAILED', message: 'Could not create product.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/admin/products/:id/pricing
const updatePricingSchema = z.object({
  purchasePrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  discountPrice: z.coerce.number().min(0).nullable().optional(),
  reason: z.string().trim().max(255).optional(),
});

adminRouter.patch('/products/:id/pricing', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = updatePricingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid pricing.' },
    });
    return;
  }

  try {
    calculateProductMargin(
      parsed.data.purchasePrice,
      parsed.data.sellingPrice,
      parsed.data.discountPrice ?? null,
    );
  } catch (err) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_PRICING', message: (err as Error).message },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{
      purchase_price: string;
      selling_price: string;
      discount_price: string | null;
    }>('SELECT purchase_price, selling_price, discount_price FROM products WHERE id = $1 FOR UPDATE', [
      req.params.id,
    ]);

    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' },
      });
      return;
    }

    const old = current.rows[0];
    const updated = await client.query(
      `UPDATE products
       SET purchase_price = $1, selling_price = $2, discount_price = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [
        parsed.data.purchasePrice,
        parsed.data.sellingPrice,
        parsed.data.discountPrice ?? null,
        req.params.id,
      ],
    );

    await client.query(
      `INSERT INTO price_history (
        product_id, old_purchase_price, new_purchase_price,
        old_selling_price, new_selling_price,
        old_discount_price, new_discount_price, changed_by, reason
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        req.params.id,
        old.purchase_price,
        parsed.data.purchasePrice,
        old.selling_price,
        parsed.data.sellingPrice,
        old.discount_price,
        parsed.data.discountPrice ?? null,
        req.user?.sub || null,
        parsed.data.reason || 'Admin price update',
      ],
    );

    await writeAuditLog(client, req, 'PRODUCT_PRICE_UPDATED', 'product', String(req.params.id), {
      oldSellingPrice: old.selling_price,
      newSellingPrice: parsed.data.sellingPrice,
      oldPurchasePrice: old.purchase_price,
      newPurchasePrice: parsed.data.purchasePrice,
    });

    await client.query('COMMIT');
    res.json({ success: true, data: { product: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update pricing error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not update product pricing.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/admin/products/:id/stock
const adjustStockSchema = z.object({
  movementType: z.enum(['RESTOCK', 'WASTAGE', 'ADJUSTMENT']),
  quantityDelta: z.coerce.number().refine((v) => v !== 0, 'Quantity change cannot be zero.'),
  notes: z.string().trim().max(255).optional(),
});

adminRouter.patch('/products/:id/stock', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = adjustStockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid stock input.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const rowRes = await client.query<{ stock_quantity: string; status: string }>(
      'SELECT stock_quantity, status FROM products WHERE id = $1 FOR UPDATE',
      [req.params.id],
    );

    if (rowRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' },
      });
      return;
    }

    const currentStock = Number(rowRes.rows[0].stock_quantity);
    const nextStock = Math.round((currentStock + parsed.data.quantityDelta) * 1000) / 1000;

    if (nextStock < 0) {
      await client.query('ROLLBACK');
      res.status(400).json({
        success: false,
        error: {
          code: 'NEGATIVE_STOCK_BLOCKED',
          message: `Stock cannot go below 0 (current stock: ${currentStock}).`,
        },
      });
      return;
    }

    const nextStatus = nextStock > 0 ? 'ACTIVE' : 'OUT_OF_STOCK';

    const updated = await client.query(
      `UPDATE products
       SET stock_quantity = $1, status = CASE WHEN status = 'INACTIVE' THEN 'INACTIVE' ELSE $2 END, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [nextStock, nextStatus, req.params.id],
    );

    await client.query(
      `INSERT INTO inventory_movements (product_id, movement_type, quantity_delta, balance_after, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        req.params.id,
        parsed.data.movementType,
        parsed.data.quantityDelta,
        nextStock,
        parsed.data.notes || null,
        req.user?.sub || null,
      ],
    );

    await writeAuditLog(client, req, 'PRODUCT_STOCK_ADJUSTED', 'product', String(req.params.id), {
      movementType: parsed.data.movementType,
      quantityDelta: parsed.data.quantityDelta,
      balanceAfter: nextStock,
    });

    await client.query('COMMIT');
    res.json({ success: true, data: { product: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Adjust stock error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not adjust stock.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/admin/products/:id/status (Approve/activate or pause product)
const productStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'OUT_OF_STOCK']),
});

adminRouter.patch('/products/:id/status', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = productStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid product status.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE products SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [parsed.data.status, req.params.id],
    );
    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' },
      });
      return;
    }

    await writeAuditLog(client, req, 'PRODUCT_STATUS_UPDATED', 'product', String(req.params.id), {
      status: parsed.data.status,
    });
    await client.query('COMMIT');
    res.json({ success: true, data: { product: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update product status error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update product status.' },
    });
  } finally {
    client.release();
  }
});

// GET /api/v1/admin/orders
adminRouter.get('/orders', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT o.*, u.full_name AS customer_name, u.email AS customer_email,
              dp.full_name AS delivery_partner_name
       FROM orders o
       JOIN users u ON u.id = o.customer_id
       LEFT JOIN users dp ON dp.id = o.assigned_delivery_id
       ORDER BY o.created_at DESC
       LIMIT 100`,
    );
    res.json({ success: true, data: { orders: result.rows } });
  } catch (err) {
    console.error('List orders error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load orders.' },
    });
  }
});

// GET /api/v1/admin/delivery-partners
adminRouter.get('/delivery-partners', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status,
              dp.vehicle_type, dp.assigned_zone, dp.is_available
       FROM users u
       JOIN delivery_profiles dp ON dp.user_id = u.id
       WHERE u.role = 'DELIVERY'
       ORDER BY u.created_at DESC`,
    );
    res.json({ success: true, data: { partners: result.rows } });
  } catch (err) {
    console.error('List delivery partners error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load delivery partners.' },
    });
  }
});

// POST /api/v1/admin/delivery-partners
const createDeliveryPartnerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().min(8).max(20),
  password: z.string().min(8).max(100),
  vehicleType: z.string().trim().min(2).max(50).default('Two-Wheeler'),
  assignedZone: z.string().trim().min(2).max(100).default('Kuppam Central'),
});

adminRouter.post('/delivery-partners', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createDeliveryPartnerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid delivery partner details.',
      },
    });
    return;
  }

  const input = parsed.data;
  const client = await db.connect();

  try {
    const existing = await client.query('SELECT id FROM users WHERE email = $1', [input.email]);
    if (existing.rows.length > 0) {
      res.status(409).json({
        success: false,
        error: { code: 'EMAIL_EXISTS', message: 'Email is already registered.' },
      });
      return;
    }

    const passwordHash = await hashPassword(input.password);
    await client.query('BEGIN');

    const userRes = await client.query<{ id: string }>(
      `INSERT INTO users (full_name, email, phone, password_hash, role, status)
       VALUES ($1, $2, $3, $4, 'DELIVERY', 'ACTIVE')
       RETURNING id`,
      [input.fullName, input.email, input.phone, passwordHash],
    );

    const userId = userRes.rows[0].id;
    await client.query(
      `INSERT INTO delivery_profiles (user_id, vehicle_type, assigned_zone, is_available)
       VALUES ($1, $2, $3, TRUE)`,
      [userId, input.vehicleType, input.assignedZone],
    );

    await writeAuditLog(client, req, 'DELIVERY_PARTNER_CREATED', 'delivery_partner', userId, {
      email: input.email,
      assignedZone: input.assignedZone,
    });

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { partnerId: userId } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create delivery partner error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not create delivery partner.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/admin/orders/:id/assign-delivery
const assignDeliverySchema = z.object({
  deliveryPartnerId: z.string().uuid().nullable(),
});

adminRouter.patch('/orders/:id/assign-delivery', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = assignDeliverySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid delivery partner ID.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    if (parsed.data.deliveryPartnerId) {
      const partner = await client.query(
        `SELECT id FROM users WHERE id = $1 AND role = 'DELIVERY' AND status = 'ACTIVE'`,
        [parsed.data.deliveryPartnerId],
      );
      if (partner.rows.length === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({
          success: false,
          error: { code: 'PARTNER_NOT_FOUND', message: 'Active delivery partner not found.' },
        });
        return;
      }
    }

    const updated = await client.query(
      `UPDATE orders
       SET assigned_delivery_id = $1::uuid,
           order_status = CASE WHEN order_status = 'PLACED' AND $1::uuid IS NOT NULL THEN 'CONFIRMED' ELSE order_status END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [parsed.data.deliveryPartnerId, req.params.id],
    );

    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'ORDER_NOT_FOUND', message: 'Order not found.' },
      });
      return;
    }

    await writeAuditLog(client, req, 'ORDER_DELIVERY_ASSIGNED', 'order', String(req.params.id), {
      deliveryPartnerId: parsed.data.deliveryPartnerId,
    });

    await client.query('COMMIT');
    res.json({ success: true, data: { order: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Assign delivery error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not assign delivery partner.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/admin/orders/:id/status
const updateOrderSchema = z.object({
  orderStatus: z.enum(['PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  paymentStatus: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']).optional(),
});

adminRouter.patch('/orders/:id/status', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = updateOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid order update.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE orders
       SET order_status = $1,
           payment_status = COALESCE($2, payment_status),
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [parsed.data.orderStatus, parsed.data.paymentStatus || null, req.params.id],
    );

    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'ORDER_NOT_FOUND', message: 'Order not found.' },
      });
      return;
    }

    await writeAuditLog(client, req, 'ORDER_STATUS_UPDATED', 'order', String(req.params.id), parsed.data);
    await client.query('COMMIT');
    res.json({ success: true, data: { order: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update order status error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update order.' },
    });
  } finally {
    client.release();
  }
});

// GET /api/v1/admin/audit-logs
adminRouter.get('/audit-logs', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT al.id, al.actor_role, al.action, al.entity_type, al.entity_id, al.metadata, al.created_at,
              u.email AS actor_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 100`,
    );
    res.json({ success: true, data: { logs: result.rows } });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load audit logs.' },
    });
  }
});

// --- COMBO OFFERS ---

adminRouter.get('/combos', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const combosRes = await db.query(
      `SELECT * FROM combo_offers ORDER BY created_at DESC`,
    );
    const itemsRes = await db.query(
      `SELECT ci.combo_id, ci.product_id, ci.quantity, p.name AS product_name,
              p.unit_quantity, p.unit_type, p.selling_price, p.purchase_price
       FROM combo_offer_items ci
       JOIN products p ON p.id = ci.product_id`,
    );

    const itemsByCombo = itemsRes.rows.reduce<Record<string, typeof itemsRes.rows>>((acc, row) => {
      const key = String(row.combo_id);
      acc[key] = acc[key] || [];
      acc[key].push(row);
      return acc;
    }, {});

    const combos = combosRes.rows.map((combo) => {
      const items = itemsByCombo[String(combo.id)] || [];
      const normalPrice = items.reduce(
        (sum, i) => sum + Number(i.selling_price) * Number(i.quantity),
        0,
      );
      const comboCost = items.reduce(
        (sum, i) => sum + Number(i.purchase_price) * Number(i.quantity),
        0,
      );
      return {
        ...combo,
        items,
        normal_price: Math.round(normalPrice * 100) / 100,
        combo_cost: Math.round(comboCost * 100) / 100,
        expected_margin: Math.round((Number(combo.offer_price) - comboCost) * 100) / 100,
      };
    });

    res.json({ success: true, data: { combos } });
  } catch (err) {
    console.error('List combos error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load combo offers.' },
    });
  }
});

const createComboSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(500).optional(),
  offerPrice: z.coerce.number().min(0),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  maxRedemptions: z.coerce.number().int().positive().nullable().optional(),
  perCustomerLimit: z.coerce.number().int().positive().nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.coerce.number().positive(),
      }),
    )
    .min(2, 'A combo offer must include at least 2 products.'),
});

adminRouter.post('/combos', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createComboSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid combo.' },
    });
    return;
  }

  const input = parsed.data;
  if (new Date(input.endDate) <= new Date(input.startDate)) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_DATES', message: 'End date must be after start date.' },
    });
    return;
  }

  const slug = `${slugify(input.title)}-${Date.now().toString(36)}`;
  const client = await db.connect();

  try {
    await client.query('BEGIN');
    const comboRes = await client.query<{ id: string }>(
      `INSERT INTO combo_offers (
        title, slug, description, offer_price, start_date, end_date,
        max_redemptions, per_customer_limit, is_active
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE)
      RETURNING *`,
      [
        input.title,
        slug,
        input.description || null,
        input.offerPrice,
        input.startDate,
        input.endDate,
        input.maxRedemptions ?? null,
        input.perCustomerLimit ?? null,
      ],
    );

    const comboId = comboRes.rows[0].id;
    for (const item of input.items) {
      await client.query(
        `INSERT INTO combo_offer_items (combo_id, product_id, quantity) VALUES ($1, $2, $3)`,
        [comboId, item.productId, item.quantity],
      );
    }

    await writeAuditLog(client, req, 'COMBO_CREATED', 'combo', comboId, {
      title: input.title,
      offerPrice: input.offerPrice,
    });
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { combo: comboRes.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create combo error:', err);
    res.status(400).json({
      success: false,
      error: { code: 'COMBO_CREATE_FAILED', message: 'Could not create combo offer.' },
    });
  } finally {
    client.release();
  }
});

adminRouter.patch('/combos/:id/toggle', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE combo_offers SET is_active = NOT is_active, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id],
    );
    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Combo not found.' } });
      return;
    }
    await writeAuditLog(client, req, 'COMBO_TOGGLED', 'combo', String(req.params.id), {
      isActive: updated.rows[0].is_active,
    });
    await client.query('COMMIT');
    res.json({ success: true, data: { combo: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Toggle combo error:', err);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to toggle combo.' } });
  } finally {
    client.release();
  }
});

// --- COUPONS ---

adminRouter.get('/coupons', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;
  try {
    const result = await db.query('SELECT * FROM coupons ORDER BY created_at DESC');
    res.json({ success: true, data: { coupons: result.rows } });
  } catch (err) {
    console.error('List coupons error:', err);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to load coupons.' } });
  }
});

const createCouponSchema = z.object({
  code: z.string().trim().min(3).max(40).toUpperCase(),
  discountType: z.enum(['PERCENT', 'FIXED']),
  discountValue: z.coerce.number().positive(),
  minOrderAmount: z.coerce.number().min(0).default(0),
  maxDiscountAmount: z.coerce.number().min(0).nullable().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  maxRedemptions: z.coerce.number().int().positive().nullable().optional(),
});

adminRouter.post('/coupons', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createCouponSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid coupon.' },
    });
    return;
  }

  const input = parsed.data;
  if (input.discountType === 'PERCENT' && input.discountValue > 90) {
    res.status(400).json({
      success: false,
      error: { code: 'INVALID_DISCOUNT', message: 'Percentage discount cannot exceed 90%.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const created = await client.query<{ id: string }>(
      `INSERT INTO coupons (
        code, discount_type, discount_value, min_order_amount, max_discount_amount,
        start_date, end_date, max_redemptions
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *`,
      [
        input.code,
        input.discountType,
        input.discountValue,
        input.minOrderAmount,
        input.maxDiscountAmount ?? null,
        input.startDate,
        input.endDate,
        input.maxRedemptions ?? null,
      ],
    );
    await writeAuditLog(client, req, 'COUPON_CREATED', 'coupon', created.rows[0].id, { code: input.code });
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { coupon: created.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create coupon error:', err);
    res.status(400).json({
      success: false,
      error: { code: 'COUPON_CREATE_FAILED', message: 'Could not create coupon (duplicate code?).' },
    });
  } finally {
    client.release();
  }
});

adminRouter.patch('/coupons/:id/toggle', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE coupons SET is_active = NOT is_active WHERE id = $1 RETURNING *`,
      [req.params.id],
    );
    if (updated.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Coupon not found.' } });
      return;
    }
    await writeAuditLog(client, req, 'COUPON_TOGGLED', 'coupon', String(req.params.id), {
      isActive: updated.rows[0].is_active,
    });
    await client.query('COMMIT');
    res.json({ success: true, data: { coupon: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Toggle coupon error:', err);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to toggle coupon.' } });
  } finally {
    client.release();
  }
});

// --- BUSINESS EXPENSES & FINANCIAL REPORTS ---

adminRouter.get('/expenses', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT * FROM business_expenses ORDER BY expense_date DESC, created_at DESC LIMIT 100`,
    );
    res.json({ success: true, data: { expenses: result.rows } });
  } catch (err) {
    console.error('List expenses error:', err);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to load expenses.' } });
  }
});

const createExpenseSchema = z.object({
  category: z.enum(['DELIVERY_FUEL', 'PACKAGING', 'CHILLING', 'WASTAGE', 'OPERATIONS', 'MARKETING', 'OTHER']),
  description: z.string().trim().min(2).max(255),
  amount: z.coerce.number().min(0),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

adminRouter.post('/expenses', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = createExpenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid expense.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const created = await client.query<{ id: string }>(
      `INSERT INTO business_expenses (category, description, amount, expense_date, recorded_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        parsed.data.category,
        parsed.data.description,
        parsed.data.amount,
        parsed.data.expenseDate,
        req.user?.sub || null,
      ],
    );
    await writeAuditLog(client, req, 'EXPENSE_RECORDED', 'expense', created.rows[0].id, parsed.data);
    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { expense: created.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Create expense error:', err);
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Failed to record expense.' } });
  } finally {
    client.release();
  }
});

// GET /api/v1/admin/reports/financial
adminRouter.get('/reports/financial', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const [totalsRes, expensesRes, wastageRes, dailyRes, subsRes] = await Promise.all([
      db.query<{
        order_count: string;
        gross_revenue: string;
        discount_total: string;
        total_cost: string;
        gross_profit: string;
      }>(
        `SELECT COUNT(*)::text AS order_count,
                COALESCE(SUM(subtotal), 0)::text AS gross_revenue,
                COALESCE(SUM(discount_total), 0)::text AS discount_total,
                COALESCE(SUM(total_cost), 0)::text AS total_cost,
                COALESCE(SUM(gross_profit), 0)::text AS gross_profit
         FROM orders
         WHERE order_status != 'CANCELLED'`,
      ),
      db.query<{ total_expenses: string }>(
        `SELECT COALESCE(SUM(amount), 0)::text AS total_expenses FROM business_expenses`,
      ),
      db.query<{ wastage_units: string }>(
        `SELECT COALESCE(ABS(SUM(quantity_delta)), 0)::text AS wastage_units
         FROM inventory_movements
         WHERE movement_type = 'WASTAGE'`,
      ),
      db.query<{ day: string; order_count: string; revenue: string; profit: string }>(
        `SELECT TO_CHAR(created_at::date, 'YYYY-MM-DD') AS day,
                COUNT(*)::text AS order_count,
                COALESCE(SUM(total_amount), 0)::text AS revenue,
                COALESCE(SUM(gross_profit), 0)::text AS profit
         FROM orders
         WHERE order_status != 'CANCELLED'
         GROUP BY created_at::date
         ORDER BY created_at::date DESC
         LIMIT 14`,
      ),
      db.query<{ active_subscriptions: string }>(
        `SELECT COUNT(*)::text AS active_subscriptions FROM subscriptions WHERE status = 'ACTIVE'`,
      ),
    ]);

    const t = totalsRes.rows[0];
    const grossProfit = Number(t.gross_profit);
    const totalExpenses = Number(expensesRes.rows[0].total_expenses);
    const netProfit = calculateNetProfit(grossProfit, totalExpenses);

    res.json({
      success: true,
      data: {
        summary: {
          orderCount: Number(t.order_count),
          activeSubscriptions: Number(subsRes.rows[0].active_subscriptions),
          grossRevenue: Number(t.gross_revenue),
          discountTotal: Number(t.discount_total),
          netSales: Math.round((Number(t.gross_revenue) - Number(t.discount_total)) * 100) / 100,
          totalProductCost: Number(t.total_cost),
          grossProfit,
          totalExpenses,
          netProfit,
          wastageUnits: Number(wastageRes.rows[0].wastage_units),
        },
        dailySales: dailyRes.rows,
      },
    });
  } catch (err) {
    console.error('Financial report error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not generate financial report.' },
    });
  }
});

// GET /api/v1/admin/reports/orders.csv
adminRouter.get('/reports/orders.csv', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT o.order_number, o.created_at, u.full_name, o.order_status,
              o.payment_method, o.payment_status, o.subtotal, o.discount_total,
              o.total_amount, o.total_cost, o.gross_profit, o.coupon_code
       FROM orders o
       JOIN users u ON u.id = o.customer_id
       ORDER BY o.created_at DESC`,
    );

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const headers = [
      'Order Number',
      'Date',
      'Customer',
      'Order Status',
      'Payment Method',
      'Payment Status',
      'Subtotal',
      'Discount',
      'Net Total',
      'Product Cost',
      'Gross Profit',
      'Coupon',
    ];
    const rows = result.rows.map((r) =>
      [
        r.order_number,
        new Date(r.created_at as string).toISOString(),
        r.full_name,
        r.order_status,
        r.payment_method,
        r.payment_status,
        r.subtotal,
        r.discount_total,
        r.total_amount,
        r.total_cost,
        r.gross_profit,
        r.coupon_code || '',
      ]
        .map(escapeCsv)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart-dairy-orders-report.csv"');
    res.send([headers.join(','), ...rows].join('\n'));
  } catch (err) {
    console.error('CSV export error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to export CSV report.' },
    });
  }
});

// GET /api/v1/admin/audit-logs
adminRouter.get('/audit-logs', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT al.id, al.actor_role, al.action, al.entity_type, al.entity_id, al.metadata, al.created_at,
              u.email AS actor_email
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 100`,
    );
    res.json({ success: true, data: { logs: result.rows } });
  } catch (err) {
    console.error('Audit logs error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load audit logs.' },
    });
  }
});
