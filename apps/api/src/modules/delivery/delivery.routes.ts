import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../../middleware/auth.js';

export const deliveryRouter = Router();

deliveryRouter.use(requireAuth, requireRole('DELIVERY'));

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

// GET /api/v1/delivery/orders
// Strictly shows ONLY orders assigned to this delivery partner and ONLY minimal delivery info.
deliveryRouter.get('/orders', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  try {
    const ordersRes = await db.query(
      `SELECT o.id, o.order_number, o.address_snapshot, o.payment_method, o.payment_status,
              o.order_status, o.total_amount, o.created_at, o.updated_at,
              u.full_name AS customer_name, u.phone AS customer_phone
       FROM orders o
       JOIN users u ON u.id = o.customer_id
       WHERE o.assigned_delivery_id = $1
       ORDER BY
         CASE WHEN o.order_status IN ('PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY') THEN 0 ELSE 1 END,
         o.created_at DESC
       LIMIT 100`,
      [req.user!.sub],
    );

    const orderIds = ordersRes.rows.map((o) => o.id as string);
    let itemsByOrder: Record<string, unknown[]> = {};
    if (orderIds.length > 0) {
      const itemsRes = await db.query(
        `SELECT order_id, product_name_snapshot, unit_snapshot, quantity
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
    console.error('Delivery orders error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not load assigned deliveries.' },
    });
  }
});

// PATCH /api/v1/delivery/orders/:id/status
const deliveryStatusSchema = z.object({
  orderStatus: z.enum(['OUT_FOR_DELIVERY', 'DELIVERED']),
  markCodPaid: z.boolean().optional().default(false),
});

deliveryRouter.patch('/orders/:id/status', async (req: AuthenticatedRequest, res) => {
  const db = ensureDb(res);
  if (!db) return;

  const parsed = deliveryStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid delivery status update.' },
    });
    return;
  }

  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const orderRes = await client.query<{
      id: string;
      order_status: string;
      payment_method: string;
      payment_status: string;
    }>(
      `SELECT id, order_status, payment_method, payment_status
       FROM orders
       WHERE id = $1 AND assigned_delivery_id = $2
       FOR UPDATE`,
      [req.params.id, req.user!.sub],
    );

    if (orderRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({
        success: false,
        error: { code: 'ORDER_NOT_FOUND', message: 'Assigned order not found.' },
      });
      return;
    }

    const current = orderRes.rows[0];
    if (current.order_status === 'CANCELLED' || current.order_status === 'DELIVERED') {
      await client.query('ROLLBACK');
      res.status(400).json({
        success: false,
        error: {
          code: 'ORDER_FINALIZED',
          message: `Cannot update an order that is already ${current.order_status}.`,
        },
      });
      return;
    }

    const nextPaymentStatus =
      parsed.data.orderStatus === 'DELIVERED' &&
      parsed.data.markCodPaid &&
      current.payment_method === 'COD'
        ? 'PAID'
        : current.payment_status;

    const updated = await client.query(
      `UPDATE orders
       SET order_status = $1, payment_status = $2, updated_at = NOW()
       WHERE id = $3
       RETURNING id, order_number, order_status, payment_status, updated_at`,
      [parsed.data.orderStatus, nextPaymentStatus, req.params.id],
    );

    await client.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, 'DELIVERY_STATUS_UPDATED', 'order', $3, $4)`,
      [
        req.user!.sub,
        req.user!.role,
        String(req.params.id),
        JSON.stringify({
          orderStatus: parsed.data.orderStatus,
          paymentStatus: nextPaymentStatus,
        }),
      ],
    );

    await client.query('COMMIT');
    res.json({ success: true, data: { order: updated.rows[0] } });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Update delivery status error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to update delivery status.' },
    });
  } finally {
    client.release();
  }
});
