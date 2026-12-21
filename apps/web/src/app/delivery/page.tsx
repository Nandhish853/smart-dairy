'use client';

import { useCallback, useEffect, useState } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';
import {
  fetchDeliveryOrders,
  updateDeliveryOrderStatus,
  type DeliveryOrder,
} from '@/lib/api';

type DeliveryTab = 'active' | 'history';

export default function DeliveryPortalPage() {
  return (
    <RoleGuard allowedRoles={['DELIVERY']} portalName="Delivery Team Portal">
      <DeliveryPortalContent />
    </RoleGuard>
  );
}

function DeliveryPortalContent() {
  const [tab, setTab] = useState<DeliveryTab>('active');
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDeliveryOrders();
      setOrders(res.orders);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load assigned deliveries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleStatusUpdate(
    orderId: string,
    nextStatus: 'OUT_FOR_DELIVERY' | 'DELIVERED',
    markCodPaid = false,
  ) {
    setError(null);
    setNotice(null);
    try {
      await updateDeliveryOrderStatus(orderId, nextStatus, markCodPaid);
      setNotice(`Order updated to ${nextStatus}.`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update delivery status.');
    }
  }

  const activeOrders = orders.filter((o) =>
    ['PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY'].includes(o.order_status),
  );
  const historyOrders = orders.filter((o) => ['DELIVERED', 'CANCELLED'].includes(o.order_status));
  const visible = tab === 'active' ? activeOrders : historyOrders;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-leaf)]">
                Delivery Team Portal
              </span>
              <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)] sm:text-3xl">
                Assigned Deliveries
              </h1>
            </div>
            <SystemHealthBadge />
          </div>

          <div className="mt-5 flex gap-2 border-b border-[var(--sd-border)] pb-3">
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                tab === 'active'
                  ? 'bg-[var(--sd-forest)] text-white'
                  : 'bg-[var(--sd-cream)] text-[var(--sd-muted)]'
              }`}
            >
              Active Route ({activeOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                tab === 'history'
                  ? 'bg-[var(--sd-forest)] text-white'
                  : 'bg-[var(--sd-cream)] text-[var(--sd-muted)]'
              }`}
            >
              Delivery History ({historyOrders.length})
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {notice}
            </div>
          )}

          {loading ? (
            <p className="mt-6 text-sm text-[var(--sd-muted)]">Loading assigned deliveries...</p>
          ) : visible.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[var(--sd-border)] bg-[var(--sd-cream)] p-8 text-center">
              <p className="text-sm font-medium text-[var(--sd-forest)]">
                {tab === 'active'
                  ? 'No active deliveries assigned to you right now.'
                  : 'No completed deliveries in your history yet.'}
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {visible.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-bold text-[var(--sd-forest)]">{order.order_number}</h2>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sd-leaf)]">
                          {order.order_status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[var(--sd-ink)]">
                        {order.customer_name}
                        {order.customer_phone && (
                          <>
                            {' • '}
                            <a
                              href={`tel:${order.customer_phone}`}
                              className="text-[var(--sd-leaf)] underline"
                            >
                              {order.customer_phone}
                            </a>
                          </>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-[var(--sd-muted)]">
                        {order.address_snapshot.label}: {order.address_snapshot.address_line1},{' '}
                        {order.address_snapshot.city} — {order.address_snapshot.pincode}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="block text-xs text-[var(--sd-muted)]">
                        {order.payment_method} ({order.payment_status})
                      </span>
                      <span className="text-lg font-bold text-[var(--sd-forest)]">
                        ₹{Number(order.total_amount).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-white p-3 text-xs">
                    {order.items.map((item, i) => (
                      <div key={i} className="flex justify-between py-0.5">
                        <span>
                          {item.product_name_snapshot} ({item.unit_snapshot})
                        </span>
                        <span className="font-semibold">× {item.quantity}</span>
                      </div>
                    ))}
                  </div>

                  {tab === 'active' && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {order.order_status !== 'OUT_FOR_DELIVERY' && (
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(order.id, 'OUT_FOR_DELIVERY')}
                          className="rounded-xl bg-[var(--sd-amber)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Mark Out for Delivery
                        </button>
                      )}
                      {order.payment_method === 'COD' && order.payment_status === 'PENDING' ? (
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(order.id, 'DELIVERED', true)}
                          className="rounded-xl bg-[var(--sd-forest)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Collected COD & Mark Delivered
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStatusUpdate(order.id, 'DELIVERED', false)}
                          className="rounded-xl bg-[var(--sd-forest)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
  );
}
