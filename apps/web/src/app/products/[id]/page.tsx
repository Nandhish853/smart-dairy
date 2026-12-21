'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthContext';
import { useCart } from '@/components/CartContext';
import {
  createCustomerSubscription,
  fetchCustomerAddresses,
  fetchStoreProduct,
  type CustomerAddress,
  type StoreProduct,
} from '@/lib/api';

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { addItem } = useCart();

  const [product, setProduct] = useState<StoreProduct | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Subscription state
  const [planType, setPlanType] = useState<'WEEKLY' | 'BIWEEKLY' | 'MONTHLY'>('MONTHLY');
  const [monthlyMode, setMonthlyMode] = useState<'THIRTY_DAYS' | 'CALENDAR_MONTH'>('THIRTY_DAYS');
  const [deliveryPattern, setDeliveryPattern] = useState<'EVERY_DAY' | 'SELECTED_DAYS'>('EVERY_DAY');
  const [selectedDays, setSelectedDays] = useState<string[]>(['MON', 'WED', 'FRI']);
  const [quantity, setQuantity] = useState('1');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addressId, setAddressId] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetchStoreProduct(params.id);
        setProduct(res.product);
        if (user?.role === 'CUSTOMER') {
          const addrRes = await fetchCustomerAddresses();
          setAddresses(addrRes.addresses);
          if (addrRes.addresses.length > 0) {
            setAddressId(addrRes.addresses[0].id);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Product not found.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [params.id, user]);

  function toggleDay(day: string) {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError(null);
    setNotice(null);

    if (!user || user.role !== 'CUSTOMER') {
      router.push('/login');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createCustomerSubscription({
        productId: product.id,
        addressId,
        planType,
        monthlyMode,
        deliveryPattern,
        selectedDays: deliveryPattern === 'SELECTED_DAYS' ? selectedDays : [],
        quantity: Number(quantity),
        startDate,
        consentAccepted: consent as true,
      });
      setNotice(
        `Subscription started! ${res.scheduledCount} future deliveries have been scheduled.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create subscription.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="mx-auto max-w-4xl px-4 py-10 text-sm">Loading product...</div>;
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <p className="text-sm text-red-700">{error || 'Product not found.'}</p>
        <Link href="/" className="mt-3 inline-block text-sm font-semibold underline">
          Back to Storefront
        </Link>
      </div>
    );
  }

  const outOfStock = product.status === 'OUT_OF_STOCK' || Number(product.stock_quantity) <= 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/" className="text-xs font-semibold text-[var(--sd-leaf)] hover:underline">
        ← Back to Storefront
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        {/* Product Summary */}
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs">
          <span className="rounded-full bg-[var(--sd-mint)] px-3 py-1 text-xs font-semibold text-[var(--sd-leaf)]">
            {product.category_name}
          </span>
          <h1 className="mt-3 text-2xl font-bold text-[var(--sd-forest)]">{product.name}</h1>
          <p className="mt-1 text-sm text-[var(--sd-muted)]">
            Unit: {product.unit_quantity} {product.custom_unit_label || product.unit_type}
          </p>
          {product.description && (
            <p className="mt-4 text-sm leading-relaxed text-[var(--sd-ink)]">{product.description}</p>
          )}

          <div className="mt-6 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-[var(--sd-forest)]">
              ₹{Number(product.effective_price).toFixed(2)}
            </span>
            {product.discount_price && (
              <span className="text-sm text-[var(--sd-muted)] line-through">
                ₹{Number(product.selling_price).toFixed(2)}
              </span>
            )}
          </div>

          <p className="mt-2 text-xs font-medium text-[var(--sd-muted)]">
            {outOfStock ? 'Currently Out of Stock' : `Available stock: ${product.stock_quantity}`}
          </p>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() =>
              void addItem(product, 1)
                .then(() => setNotice('Added 1 item to cart.'))
                .catch((err) => setError((err as Error).message))
            }
            className="mt-6 w-full rounded-xl bg-[var(--sd-forest)] py-3 text-sm font-semibold text-white hover:bg-[var(--sd-leaf)] disabled:bg-stone-300"
          >
            {outOfStock ? 'Out of Stock' : 'Add One-Time Order to Cart'}
          </button>
        </div>

        {/* Subscription Builder */}
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-[var(--sd-forest)]">
            Set Up Recurring Subscription
          </h2>
          <p className="mt-1 text-xs text-[var(--sd-muted)]">
            Your unit price (₹{Number(product.effective_price).toFixed(2)}) is locked for the
            duration of this plan.
          </p>

          {error && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              {notice}
            </div>
          )}

          {!product.is_subscription_eligible ? (
            <p className="mt-4 text-sm text-[var(--sd-muted)]">
              This product is currently available for one-time orders only.
            </p>
          ) : (
            <form onSubmit={handleSubscribe} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--sd-ink)]">Plan</label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      ['WEEKLY', 'Weekly (7d)'],
                      ['BIWEEKLY', '15 Days'],
                      ['MONTHLY', 'Monthly'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPlanType(val)}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        planType === val
                          ? 'border-[var(--sd-forest)] bg-[var(--sd-forest)] text-white'
                          : 'border-[var(--sd-border)] bg-[var(--sd-cream)] text-[var(--sd-ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {planType === 'MONTHLY' && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                    Monthly Duration Mode
                  </label>
                  <select
                    value={monthlyMode}
                    onChange={(e) => setMonthlyMode(e.target.value as typeof monthlyMode)}
                    className="mt-1 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                  >
                    <option value="THIRTY_DAYS">30-Day Plan</option>
                    <option value="CALENDAR_MONTH">Calendar Month</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                  Delivery Days
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryPattern('EVERY_DAY')}
                    className={`rounded-lg border py-2 text-xs font-semibold ${
                      deliveryPattern === 'EVERY_DAY'
                        ? 'border-[var(--sd-forest)] bg-[var(--sd-forest)] text-white'
                        : 'border-[var(--sd-border)] bg-[var(--sd-cream)]'
                    }`}
                  >
                    Every Day
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryPattern('SELECTED_DAYS')}
                    className={`rounded-lg border py-2 text-xs font-semibold ${
                      deliveryPattern === 'SELECTED_DAYS'
                        ? 'border-[var(--sd-forest)] bg-[var(--sd-forest)] text-white'
                        : 'border-[var(--sd-border)] bg-[var(--sd-cream)]'
                    }`}
                  >
                    Selected Days
                  </button>
                </div>
                {deliveryPattern === 'SELECTED_DAYS' && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WEEKDAYS.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                          selectedDays.includes(day)
                            ? 'bg-[var(--sd-leaf)] text-white'
                            : 'bg-[var(--sd-cream)] text-[var(--sd-muted)]'
                        }`}
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                    Quantity / Day
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {user?.role === 'CUSTOMER' ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                    Delivery Address
                  </label>
                  {addresses.length === 0 ? (
                    <p className="mt-1 text-xs text-amber-800">
                      No address saved yet. Add one in{' '}
                      <Link href="/cart" className="font-semibold underline">
                        Cart & Addresses
                      </Link>
                      .
                    </p>
                  ) : (
                    <select
                      required
                      value={addressId}
                      onChange={(e) => setAddressId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}: {a.address_line1}, {a.city}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ) : (
                <p className="rounded-lg bg-[var(--sd-cream)] p-2.5 text-xs text-[var(--sd-muted)]">
                  Please{' '}
                  <Link href="/login" className="font-semibold text-[var(--sd-leaf)] underline">
                    sign in as a Customer
                  </Link>{' '}
                  to select your delivery address and activate a subscription.
                </p>
              )}

              <label className="flex items-start gap-2 text-xs text-[var(--sd-muted)]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  I explicitly consent to this recurring delivery schedule at the locked price of ₹
                  {Number(product.effective_price).toFixed(2)} per unit (can be paused or cancelled
                  anytime).
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting || !consent || (user?.role === 'CUSTOMER' && !addressId)}
                className="w-full rounded-xl bg-[var(--sd-amber)] py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {submitting ? 'Scheduling...' : 'Start Subscription'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
