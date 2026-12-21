'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthContext';
import { useCart } from '@/components/CartContext';
import {
  createCustomerAddress,
  fetchCustomerAddresses,
  placeCustomerOrder,
  type CustomerAddress,
} from '@/lib/api';

export default function CartPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { items, subtotal, updateQuantity, removeItem, clearLocalCart, refreshCart } = useCart();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'MANUAL_UPI'>('COD');
  const [upiReference, setUpiReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  // Add address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('Kuppam');
  const [addrState, setAddrState] = useState('Andhra Pradesh');
  const [addrPincode, setAddrPincode] = useState('517425');

  const loadAddresses = useCallback(async () => {
    if (user?.role !== 'CUSTOMER') return;
    try {
      const res = await fetchCustomerAddresses();
      setAddresses(res.addresses);
      if (res.addresses.length > 0 && !selectedAddressId) {
        setSelectedAddressId(res.addresses[0].id);
      }
    } catch {
      // Handled via error display if needed
    }
  }, [selectedAddressId, user]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  async function handleSaveAddress(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await createCustomerAddress({
        label: addrLabel,
        addressLine1: addrLine1,
        city: addrCity,
        state: addrState,
        pincode: addrPincode,
        isDefault: addresses.length === 0,
      });
      setAddrLine1('');
      setShowAddrForm(false);
      await loadAddresses();
      setSelectedAddressId(res.address.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save address.');
    }
  }

  async function handleCheckout() {
    setError(null);
    if (!user || user.role !== 'CUSTOMER') {
      router.push('/login');
      return;
    }
    if (!selectedAddressId) {
      setError('Please select or add a delivery address.');
      return;
    }

    setPlacingOrder(true);
    try {
      await placeCustomerOrder({
        addressId: selectedAddressId,
        paymentMethod,
        upiReference: paymentMethod === 'MANUAL_UPI' ? upiReference : undefined,
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      });
      clearLocalCart();
      await refreshCart();
      router.push('/orders');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place order.');
    } finally {
      setPlacingOrder(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-[var(--sd-forest)]">Shopping Cart & Checkout</h1>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[var(--sd-border)] bg-white p-10 text-center">
          <p className="text-base font-semibold text-[var(--sd-forest)]">Your cart is empty</p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-xl bg-[var(--sd-forest)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Browse Fresh Produce
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {/* Cart Items */}
          <div className="space-y-3 lg:col-span-2">
            {items.map((item) => (
              <div
                key={item.productId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--sd-border)] bg-white p-4"
              >
                <div>
                  <h2 className="font-semibold text-[var(--sd-forest)]">{item.name}</h2>
                  <p className="text-xs text-[var(--sd-muted)]">
                    {item.unitLabel} • ₹{item.effectivePrice.toFixed(2)} each
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)]">
                    <button
                      type="button"
                      onClick={() => void updateQuantity(item.productId, item.quantity - 1)}
                      className="px-3 py-1 text-sm font-bold"
                    >
                      -
                    </button>
                    <span className="px-2 text-sm font-semibold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => void updateQuantity(item.productId, item.quantity + 1)}
                      className="px-3 py-1 text-sm font-bold"
                    >
                      +
                    </button>
                  </div>
                  <span className="w-20 text-right text-sm font-bold text-[var(--sd-forest)]">
                    ₹{(item.effectivePrice * item.quantity).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void removeItem(item.productId)}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Checkout Box */}
          <div className="space-y-4 rounded-2xl border border-[var(--sd-border)] bg-white p-5">
            <h2 className="text-lg font-bold text-[var(--sd-forest)]">Checkout</h2>

            {!user || user.role !== 'CUSTOMER' ? (
              <div className="rounded-xl bg-[var(--sd-cream)] p-4 text-xs text-[var(--sd-muted)]">
                Please{' '}
                <Link href="/login" className="font-semibold text-[var(--sd-leaf)] underline">
                  sign in as a Customer
                </Link>{' '}
                to select your delivery address and place your order.
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--sd-ink)]">
                      Delivery Address
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddrForm((p) => !p)}
                      className="text-xs font-semibold text-[var(--sd-leaf)] hover:underline"
                    >
                      {showAddrForm ? 'Cancel' : '+ Add New'}
                    </button>
                  </div>

                  {addresses.length > 0 && (
                    <select
                      value={selectedAddressId}
                      onChange={(e) => setSelectedAddressId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}: {a.address_line1}, {a.city} ({a.pincode})
                        </option>
                      ))}
                    </select>
                  )}

                  {showAddrForm && (
                    <form
                      onSubmit={handleSaveAddress}
                      className="mt-3 space-y-2 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-3"
                    >
                      <input
                        type="text"
                        required
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Label (Home / Shop)"
                        className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        value={addrLine1}
                        onChange={(e) => setAddrLine1(e.target.value)}
                        placeholder="House No, Street, Area"
                        className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={addrCity}
                          onChange={(e) => setAddrCity(e.target.value)}
                          placeholder="City"
                          className="rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          required
                          value={addrPincode}
                          onChange={(e) => setAddrPincode(e.target.value)}
                          placeholder="6-digit Pincode"
                          className="rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full rounded-lg bg-[var(--sd-leaf)] py-1.5 text-xs font-semibold text-white"
                      >
                        Save Address
                      </button>
                    </form>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--sd-ink)]">
                    Payment Method (₹0 MVP)
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('COD')}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === 'COD'
                          ? 'border-[var(--sd-forest)] bg-[var(--sd-forest)] text-white'
                          : 'border-[var(--sd-border)] bg-[var(--sd-cream)]'
                      }`}
                    >
                      Cash on Delivery
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('MANUAL_UPI')}
                      className={`rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === 'MANUAL_UPI'
                          ? 'border-[var(--sd-forest)] bg-[var(--sd-forest)] text-white'
                          : 'border-[var(--sd-border)] bg-[var(--sd-cream)]'
                      }`}
                    >
                      Manual UPI
                    </button>
                  </div>

                  {paymentMethod === 'MANUAL_UPI' && (
                    <input
                      type="text"
                      required
                      value={upiReference}
                      onChange={(e) => setUpiReference(e.target.value)}
                      placeholder="Enter UPI Transaction ID / Ref"
                      className="mt-2 w-full rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs"
                    />
                  )}
                </div>
              </>
            )}

            <div className="border-t border-[var(--sd-border)] pt-3">
              <div className="flex justify-between text-sm font-bold text-[var(--sd-forest)]">
                <span>Order Total</span>
                <span>₹{subtotal.toFixed(2)}</span>
              </div>
              <button
                type="button"
                disabled={placingOrder}
                onClick={() => void handleCheckout()}
                className="mt-4 w-full rounded-xl bg-[var(--sd-forest)] py-3 text-sm font-semibold text-white hover:bg-[var(--sd-leaf)] disabled:opacity-60"
              >
                {placingOrder ? 'Placing Order...' : 'Confirm & Place Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
