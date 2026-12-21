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
