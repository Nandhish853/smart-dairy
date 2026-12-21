import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../../middleware/auth.js';
import { slugify } from '../../utils/pricing.js';

export const farmerRouter = Router();

farmerRouter.use(requireAuth, requireRole('FARMER'));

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

// GET /api/v1/farmer/dashboard
farmerRouter.get('/dashboard', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const [profileRes, productsRes, ordersRes, categoriesRes] = await Promise.all([
      db.query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.preferred_language,
                fp.farm_name, fp.farm_location, fp.city, fp.state, fp.verification_status, fp.notes
         FROM users u
         JOIN farmer_profiles fp ON fp.user_id = u.id
         WHERE u.id = $1`,
        [req.user!.sub],
      ),
      db.query(
        `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.description,
                p.unit_type, p.custom_unit_label, p.unit_quantity,
                p.purchase_price, p.stock_quantity, p.status, p.updated_at
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.supplier_farmer_id = $1
         ORDER BY p.created_at DESC`,
        [req.user!.sub],
      ),
      db.query(
        `SELECT oi.id, o.order_number, o.order_status, o.created_at,
                oi.product_name_snapshot, oi.unit_snapshot, oi.quantity,
                oi.unit_purchase_price,
                ROUND((oi.unit_purchase_price * oi.quantity)::numeric, 2) AS farmer_earning
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         JOIN products p ON p.id = oi.product_id
         WHERE p.supplier_farmer_id = $1
         ORDER BY o.created_at DESC
         LIMIT 100`,
        [req.user!.sub],
      ),
      db.query(
        `SELECT id, name FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC`,
      ),
    ]);

    const orders = ordersRes.rows;
    let totalEarnings = 0;
    let deliveredEarnings = 0;
    for (const row of orders) {
      if (row.order_status === 'CANCELLED') continue;
      const amt = Number(row.farmer_earning);
      totalEarnings += amt;
      if (row.order_status === 'DELIVERED') {
        deliveredEarnings += amt;
      }
    }

    res.json({
      success: true,
      data: {
        profile: profileRes.rows[0] || null,
        products: productsRes.rows,
        orders,
        categories: categoriesRes.rows,
        summary: {
          productCount: productsRes.rows.length,
          orderCount: orders.length,
          totalEarnings: Math.round(totalEarnings * 100) / 100,
          deliveredEarnings: Math.round(deliveredEarnings * 100) / 100,
        },
      },
    });
  } catch (err) {
    console.error('Farmer dashboard error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load farmer dashboard.' },
    });
  }
});

// PATCH /api/v1/farmer/profile
const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional().or(z.literal('')),
  preferredLanguage: z.enum(['en', 'te', 'hi']),
  farmName: z.string().trim().min(2).max(150),
  farmLocation: z.string().trim().min(2).max(255),
  city: z.string().trim().min(2).max(100).default('Kuppam'),
});

farmerRouter.patch('/profile', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid profile.' },
    });
    return;
  }

  const input = parsed.data;
  const client = await db.connect();

  try {
    await client.query('BEGIN');
    await client.query(
      `UPDATE users
       SET full_name = $1, phone = $2, preferred_language = $3, updated_at = NOW()
       WHERE id = $4`,
      [input.fullName, input.phone || null, input.preferredLanguage, req.user!.sub],
    );
    await client.query(
      `UPDATE farmer_profiles
       SET farm_name = $1, farm_location = $2, city = $3, updated_at = NOW()
       WHERE user_id = $4`,
      [input.farmName, input.farmLocation, input.city, req.user!.sub],
    );
    await client.query('COMMIT');
    res.json({ success: true, data: { updated: true } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update farmer profile error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not update profile.' },
    });
  } finally {
    client.release();
  }
});

// POST /api/v1/farmer/products (Farmer proposes a product; stays INACTIVE until Super Admin sets selling price)
const submitProductSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1000).optional(),
  unitType: z.enum(['kg', 'g', 'L', 'ml', 'pieces', 'bundles', 'packets', 'custom']),
  customUnitLabel: z.string().trim().max(40).optional(),
  unitQuantity: z.coerce.number().positive().default(1),
  proposedPurchasePrice: z.coerce.number().min(0),
  stockQuantity: z.coerce.number().min(0),
});

farmerRouter.post('/products', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = submitProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid product.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    const profileRes = await client.query<{ verification_status: string }>(
      'SELECT verification_status FROM farmer_profiles WHERE user_id = $1',
      [req.user!.sub],
    );

    if (profileRes.rows[0]?.verification_status !== 'APPROVED') {
      res.status(403).json({
        success: false,
        error: {
          code: 'FARMER_NOT_APPROVED',
          message: 'Your farm account must be approved by Super Admin before submitting products.',
        },
      });
      return;
    }

    const input = parsed.data;
    const slug = `${slugify(input.name)}-${Date.now().toString(36)}`;

    await client.query('BEGIN');
    // Super Admin controls customer-facing selling_price and activation (status starts INACTIVE for Admin review)
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO products (
        category_id, supplier_farmer_id, name, slug, description,
        unit_type, custom_unit_label, unit_quantity,
        purchase_price, selling_price, stock_quantity, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9,$10,'INACTIVE')
      RETURNING *`,
      [
        input.categoryId,
        req.user!.sub,
        input.name,
        slug,
        input.description || null,
        input.unitType,
        input.customUnitLabel || null,
        input.unitQuantity,
        input.proposedPurchasePrice,
        input.stockQuantity,
      ],
    );

    if (input.stockQuantity > 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity_delta, balance_after, notes, created_by)
         VALUES ($1, 'RESTOCK', $2, $2, 'Farmer initial supply stock', $3)`,
        [inserted.rows[0].id, input.stockQuantity, req.user!.sub],
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: { product: inserted.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Farmer submit product error:', err);
    res.status(400).json({
      success: false,
      error: { code: 'PRODUCT_SUBMIT_FAILED', message: 'Could not submit product.' },
    });
  } finally {
    client.release();
  }
});

// PATCH /api/v1/farmer/products/:id/stock (Farmer updates availability/stock of their own product)
const farmerStockSchema = z.object({
  stockQuantity: z.coerce.number().min(0),
});

farmerRouter.patch('/products/:id/stock', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = farmerStockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Stock quantity must be 0 or greater.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ stock_quantity: string; status: string }>(
      `SELECT stock_quantity, status
       FROM products
       WHERE id = $1 AND supplier_farmer_id = $2
       FOR UPDATE`,
      [req.params.id, req.user!.sub],
    );

    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found for your farm.' },
      });
      return;
    }

    const prevStock = Number(existing.rows[0].stock_quantity);
    const nextStock = Math.round(parsed.data.stockQuantity * 1000) / 1000;
    const delta = Math.round((nextStock - prevStock) * 1000) / 1000;

    // Preserve INACTIVE if awaiting Admin approval; otherwise toggle ACTIVE / OUT_OF_STOCK
    const currentStatus = existing.rows[0].status;
    const nextStatus =
      currentStatus === 'INACTIVE' ? 'INACTIVE' : nextStock > 0 ? 'ACTIVE' : 'OUT_OF_STOCK';

    const updated = await client.query(
      `UPDATE products
       SET stock_quantity = $1, status = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [nextStock, nextStatus, req.params.id],
    );

    if (delta !== 0) {
      await client.query(
        `INSERT INTO inventory_movements (product_id, movement_type, quantity_delta, balance_after, notes, created_by)
         VALUES ($1, 'ADJUSTMENT', $2, $3, 'Farmer stock update', $4)`,
        [req.params.id, delta, nextStock, req.user!.sub],
      );
    }

    await client.query('COMMIT');
    res.json({ success: true, data: { product: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Farmer stock update error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update stock.' },
    });
  } finally {
    client.release();
  }
});
