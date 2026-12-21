import { Router } from 'express';
import { pool } from '../../db/pool.js';

export const storeRouter = Router();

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

// GET /api/v1/store/categories
storeRouter.get('/categories', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT id, name, slug, description, parent_id, sort_order
       FROM categories
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, name ASC`,
    );
    res.json({ success: true, data: { categories: result.rows } });
  } catch (err) {
    console.error('Store categories error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load categories.' },
    });
  }
});

// GET /api/v1/store/products
storeRouter.get('/products', async (req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const categorySlug = typeof req.query.categorySlug === 'string' ? req.query.categorySlug.trim() : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const conditions: string[] = [`p.status IN ('ACTIVE', 'OUT_OF_STOCK')`, `c.is_active = TRUE`];
  const params: unknown[] = [];

  if (categorySlug) {
    params.push(categorySlug);
    conditions.push(`c.slug = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${params.length} OR COALESCE(p.description, '') ILIKE $${params.length})`);
  }

  try {
    const result = await db.query(
      `SELECT p.id, p.category_id, c.name AS category_name, c.slug AS category_slug,
              p.name, p.slug, p.description, p.image_url,
              p.unit_type, p.custom_unit_label, p.unit_quantity,
              p.selling_price, p.discount_price,
              COALESCE(p.discount_price, p.selling_price) AS effective_price,
              p.stock_quantity, p.is_subscription_eligible, p.status
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY p.status ASC, p.created_at DESC`,
      params,
    );
    res.json({ success: true, data: { products: result.rows } });
  } catch (err) {
    console.error('Store products error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load products.' },
    });
  }
});

// GET /api/v1/store/products/:id
storeRouter.get('/products/:id', async (req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const result = await db.query(
      `SELECT p.id, p.category_id, c.name AS category_name, c.slug AS category_slug,
              p.name, p.slug, p.description, p.image_url,
              p.unit_type, p.custom_unit_label, p.unit_quantity,
              p.selling_price, p.discount_price,
              COALESCE(p.discount_price, p.selling_price) AS effective_price,
              p.stock_quantity, p.is_subscription_eligible, p.status
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1 AND p.status IN ('ACTIVE', 'OUT_OF_STOCK')`,
      [req.params.id],
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        success: false,
        error: { code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' },
      });
      return;
    }

    res.json({ success: true, data: { product: result.rows[0] } });
  } catch (err) {
    console.error('Store product detail error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load product details.' },
    });
  }
});

// GET /api/v1/store/combos
storeRouter.get('/combos', async (_req, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const combosRes = await db.query(
      `SELECT id, title, slug, description, offer_price, start_date, end_date,
              max_redemptions, redemption_count
       FROM combo_offers
       WHERE is_active = TRUE
         AND start_date <= NOW()
         AND end_date >= NOW()
         AND (max_redemptions IS NULL OR redemption_count < max_redemptions)
       ORDER BY created_at DESC`,
    );

    const comboIds = combosRes.rows.map((c) => c.id as string);
    let itemsByCombo: Record<string, Record<string, unknown>[]> = {};

    if (comboIds.length > 0) {
      const itemsRes = await db.query(
        `SELECT ci.combo_id, ci.product_id, ci.quantity, p.name AS product_name,
                p.unit_quantity, p.unit_type, p.custom_unit_label,
                p.selling_price, p.stock_quantity, p.status
         FROM combo_offer_items ci
         JOIN products p ON p.id = ci.product_id
         WHERE ci.combo_id = ANY($1::uuid[])`,
        [comboIds],
      );
      itemsByCombo = itemsRes.rows.reduce<Record<string, Record<string, unknown>[]>>((acc, row) => {
        const key = String(row.combo_id);
        acc[key] = acc[key] || [];
        acc[key].push(row);
        return acc;
      }, {});
    }

    const combos = combosRes.rows.map((c) => {
      const items = itemsByCombo[String(c.id)] || [];
      const normalPrice = items.reduce(
        (sum, i) => sum + Number(i.selling_price) * Number(i.quantity),
        0,
      );
      const inStock =
        items.length > 0 &&
        items.every(
          (i) => i.status === 'ACTIVE' && Number(i.stock_quantity) >= Number(i.quantity),
        );

      return {
        id: c.id,
        title: c.title,
        slug: c.slug,
        description: c.description,
        offer_price: c.offer_price,
        normal_price: Math.round(normalPrice * 100) / 100,
        savings: Math.max(0, Math.round((normalPrice - Number(c.offer_price)) * 100) / 100),
        in_stock: inStock,
        items: items.map((i) => ({
          product_id: i.product_id,
          product_name: i.product_name,
          quantity: i.quantity,
          unit_label: `${i.unit_quantity} ${i.custom_unit_label || i.unit_type}`,
        })),
      };
    });

    res.json({ success: true, data: { combos } });
  } catch (err) {
    console.error('Store combos error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load combo offers.' },
    });
  }
});
