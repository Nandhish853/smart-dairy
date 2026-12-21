'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import {
  deleteCustomerAddress,
  fetchCustomerAddresses,
  fetchCustomerOrders,
  type CustomerAddress,
  type CustomerOrder,
} from '@/lib/api';

export default function OrdersPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER']} portalName="Customer Orders">
      <OrdersContent />
    </RoleGuard>
  );
}

function OrdersContent() {
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordRes, addrRes] = await Promise.all([
        fetchCustomerOrders(),
        fetchCustomerAddresses(),
      ]);
      setOrders(ordRes.orders);
      setAddresses(addrRes.addresses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-[var(--sd-forest)]">My Orders & Addresses</h1>
          <Link
            href="/"
            className="rounded-xl bg-[var(--sd-forest)] px-4 py-2 text-xs font-semibold text-white"
          >
            Continue Shopping
          </Link>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <p className="mt-6 text-sm text-[var(--sd-muted)]">Loading orders...</p>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            {/* Orders List */}
            <div className="space-y-4 lg:col-span-2">
              <h2 className="text-base font-bold text-[var(--sd-forest)]">Order History</h2>
              {orders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--sd-border)] bg-white p-8 text-center">
                  <p className="text-sm text-[var(--sd-muted)]">You have not placed any orders yet.</p>
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[var(--sd-border)] bg-white p-5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sd-border)] pb-3">
                      <div>
                        <p className="font-bold text-[var(--sd-forest)]">{order.order_number}</p>
                        <p className="text-xs text-[var(--sd-muted)]">
                          {new Date(order.created_at).toLocaleString()} • {order.payment_method}
                          {order.upi_reference ? ` (${order.upi_reference})` : ''}
                        </p>
                      </div>
                      <span className="rounded-full bg-[var(--sd-mint)] px-3 py-1 text-xs font-semibold text-[var(--sd-leaf)]">
                        {order.order_status}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between text-xs">
                          <span>
                            {item.product_name_snapshot} ({item.unit_snapshot}) × {item.quantity}
                          </span>
                          <span className="font-semibold">
                            ₹{Number(item.line_total).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--sd-border)] pt-3 text-sm font-bold text-[var(--sd-forest)]">
                      <span>Total Paid / Due</span>
                      <span>₹{Number(order.total_amount).toFixed(2)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Saved Addresses */}
            <div className="space-y-3">
              <h2 className="text-base font-bold text-[var(--sd-forest)]">Saved Addresses</h2>
              {addresses.length === 0 ? (
                <p className="text-xs text-[var(--sd-muted)]">
                  No addresses yet. Add one during checkout in your Cart.
                </p>
              ) : (
                addresses.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[var(--sd-border)] bg-white p-4 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--sd-forest)]">{a.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteCustomerAddress(a.id)
                            .then(loadData)
                            .catch((err) => setError((err as Error).message))
                        }
                        className="text-red-700 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                    <p className="mt-1 text-[var(--sd-muted)]">
                      {a.address_line1}, {a.city}, {a.state} — {a.pincode}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
  );
}
