'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import {
  fetchCustomerSubscriptions,
  skipSubscriptionDelivery,
  updateSubscriptionStatus,
  type CustomerSubscription,
} from '@/lib/api';

export default function SubscriptionsPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER']} portalName="Customer Subscriptions">
      <SubscriptionsContent />
    </RoleGuard>
  );
}

function SubscriptionsContent() {
  const [subscriptions, setSubscriptions] = useState<CustomerSubscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSubs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCustomerSubscriptions();
      setSubscriptions(res.subscriptions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSubs();
  }, [loadSubs]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--sd-forest)]">My Subscriptions</h1>
            <p className="mt-1 text-xs text-[var(--sd-muted)]">
              Pause, resume, cancel, or skip upcoming deliveries anytime.
            </p>
          </div>
          <Link
            href="/"
            className="rounded-xl bg-[var(--sd-forest)] px-4 py-2 text-xs font-semibold text-white"
          >
            + New Subscription
          </Link>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <p className="mt-6 text-sm text-[var(--sd-muted)]">Loading subscriptions...</p>
        ) : subscriptions.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[var(--sd-border)] bg-white p-10 text-center">
            <p className="text-sm font-semibold text-[var(--sd-forest)]">
              No active subscriptions yet.
            </p>
            <p className="mt-1 text-xs text-[var(--sd-muted)]">
              Open any subscription-eligible product in the storefront to start a Weekly, 15-day,
              or Monthly plan.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="rounded-2xl border border-[var(--sd-border)] bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-[var(--sd-forest)]">
                        {sub.product_name}
                      </h2>
                      <span className="rounded-full bg-[var(--sd-mint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sd-leaf)]">
                        {sub.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--sd-muted)]">
                      {sub.plan_type} • Qty {sub.quantity} × Locked ₹
                      {Number(sub.locked_unit_price).toFixed(2)} •{' '}
                      {sub.delivery_pattern === 'EVERY_DAY'
                        ? 'Every day'
                        : `Days: ${sub.selected_days.join(', ')}`}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--sd-muted)]">
                      Deliver to: {sub.address_label} ({sub.address_line1}, {sub.city}) •{' '}
                      {sub.start_date.slice(0, 10)} to {sub.end_date.slice(0, 10)}
                    </p>
                  </div>

                  {sub.status !== 'CANCELLED' && (
                    <div className="flex gap-2">
                      {sub.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => void updateSubscriptionStatus(sub.id, 'PAUSED').then(loadSubs)}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900"
                        >
                          Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void updateSubscriptionStatus(sub.id, 'ACTIVE').then(loadSubs)}
                          className="rounded-lg bg-[var(--sd-forest)] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void updateSubscriptionStatus(sub.id, 'CANCELLED').then(loadSubs)
                        }
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {/* Upcoming Deliveries */}
                <div className="mt-4 border-t border-[var(--sd-border)] pt-3">
                  <p className="text-xs font-semibold text-[var(--sd-ink)]">
                    Scheduled Deliveries ({sub.deliveries.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sub.deliveries.slice(0, 14).map((d) => (
                      <div
                        key={d.id}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                          d.status === 'SKIPPED'
                            ? 'border-stone-200 bg-stone-100 text-stone-500 line-through'
                            : 'border-[var(--sd-border)] bg-[var(--sd-cream)] text-[var(--sd-ink)]'
                        }`}
                      >
                        <span>{d.scheduled_date.slice(0, 10)}</span>
                        {d.status === 'SCHEDULED' && sub.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() =>
                              void skipSubscriptionDelivery(sub.id, d.id).then(loadSubs)
                            }
                            className="font-semibold text-[var(--sd-amber)] hover:underline"
                          >
                            Skip
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
  );
}
