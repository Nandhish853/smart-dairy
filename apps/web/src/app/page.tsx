'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useCart } from '@/components/CartContext';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';
import {
  fetchStoreCategories,
  fetchStoreCombos,
  fetchStoreProducts,
  type StoreCategory,
  type StoreCombo,
  type StoreProduct,
} from '@/lib/api';

export default function HomePage() {
  const { addItem, addCombo } = useCart();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [combos, setCombos] = useState<StoreCombo[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const [catRes, prodRes, comboRes] = await Promise.all([
        fetchStoreCategories(),
        fetchStoreProducts({
          categorySlug: selectedCategory || undefined,
          q: searchQuery || undefined,
        }),
        fetchStoreCombos(),
      ]);
      setCategories(catRes.categories);
      setProducts(prodRes.products);
      setCombos(comboRes.combos);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Connect PostgreSQL in Milestone 2 to load live products.',
      );
      setCategories([]);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, searchQuery]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  async function handleAddToCart(product: StoreProduct) {
    setToast(null);
    try {
      await addItem(product, 1);
      setToast(`Added ${product.name} to cart.`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not add to cart.');
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero Banner */}
      <section className="rounded-3xl border border-[var(--sd-border)] bg-white p-7 shadow-xs sm:p-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SystemHealthBadge />
          <Link
            href="/subscriptions"
            className="rounded-full bg-[var(--sd-mint)] px-3.5 py-1.5 text-xs font-semibold text-[var(--sd-forest)] hover:bg-emerald-100"
          >
            Manage My Subscriptions →
          </Link>
        </div>

        <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-[var(--sd-forest)] sm:text-4xl">
          Fresh milk & farm produce, direct from Kuppam farmers to your doorstep.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--sd-muted)] sm:text-base">
          Order fresh farm essentials once or subscribe for automatic Weekly, 15-day, or Monthly
          morning deliveries.
        </p>

        {/* Search & Filter */}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search milk, vegetables, coconuts, eggs..."
            className="flex-1 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-4 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
          />
          <Link
            href="/cart"
            className="rounded-xl bg-[var(--sd-forest)] px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-[var(--sd-leaf)]"
          >
            Go to Cart & Checkout
          </Link>
        </div>

        {/* Dynamic Categories */}
        {categories.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === ''
                  ? 'bg-[var(--sd-forest)] text-white'
                  : 'bg-[var(--sd-cream)] text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
              }`}
            >
              All Products
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.slug
                    ? 'bg-[var(--sd-forest)] text-white'
                    : 'bg-[var(--sd-cream)] text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {toast && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {toast}
        </div>
      )}

      {/* Combo Offers Banner */}
      {combos.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[var(--sd-forest)]">Special Farm Combo Offers</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
              Bundle & Save
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {combos.map((combo) => (
              <div
                key={combo.id}
                className="flex flex-col justify-between rounded-2xl border border-amber-200 bg-amber-50/50 p-5"
              >
                <div>
                  <h3 className="text-base font-bold text-[var(--sd-forest)]">{combo.title}</h3>
                  <ul className="mt-2 space-y-1 text-xs text-[var(--sd-muted)]">
                    {combo.items.map((item, idx) => (
                      <li key={idx}>
                        • {item.quantity} × {item.product_name} ({item.unit_label})
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-amber-200/70 pt-3">
                  <div>
                    <span className="text-lg font-bold text-[var(--sd-forest)]">
                      ₹{Number(combo.offer_price).toFixed(2)}
                    </span>
                    {combo.normal_price > Number(combo.offer_price) && (
                      <span className="ml-2 text-xs text-[var(--sd-muted)] line-through">
                        ₹{combo.normal_price.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!combo.in_stock}
                    onClick={() => {
                      addCombo(combo);
                      setToast(`Added combo "${combo.title}" to cart.`);
                    }}
                    className="rounded-xl bg-[var(--sd-amber)] px-3.5 py-2 text-xs font-semibold text-white disabled:bg-stone-300"
                  >
                    {combo.in_stock ? 'Add Combo' : 'Out of Stock'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Product Grid */}
      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-[var(--sd-forest)]">Fresh Farm Catalogue</h2>
          <span className="text-xs font-medium text-[var(--sd-muted)]">
            {products.length} {products.length === 1 ? 'product' : 'products'}
          </span>
        </div>

        {loading ? (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-52 animate-pulse rounded-2xl border border-[var(--sd-border)] bg-white p-5"
              />
            ))}
          </div>
        ) : statusMessage ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--sd-border)] bg-white p-8 text-center">
            <h3 className="text-base font-semibold text-[var(--sd-forest)]">
              Waiting for Database Connection
            </h3>
            <p className="mt-1.5 text-sm text-[var(--sd-muted)]">{statusMessage}</p>
            <p className="mt-2 text-xs text-[var(--sd-muted)]">
              Once PostgreSQL is connected and Super Admin adds categories and products in{' '}
              <Link href="/admin" className="font-semibold text-[var(--sd-leaf)] underline">
                /admin
              </Link>
              , they appear here automatically.
            </p>
          </div>
        ) : products.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--sd-border)] bg-white p-8 text-center">
            <h3 className="text-base font-semibold text-[var(--sd-forest)]">
              No products available yet
            </h3>
            <p className="mt-1 text-sm text-[var(--sd-muted)]">
              Super Admin can add dynamic categories and products in{' '}
              <Link href="/admin" className="font-semibold text-[var(--sd-leaf)] underline">
                Super Admin Portal
              </Link>
              .
            </p>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => {
              const outOfStock = p.status === 'OUT_OF_STOCK' || Number(p.stock_quantity) <= 0;
              const unitLabel = `${p.unit_quantity} ${p.custom_unit_label || p.unit_type}`;
              const hasDiscount =
                p.discount_price !== null && Number(p.discount_price) < Number(p.selling_price);

              return (
                <div
                  key={p.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--sd-border)] bg-white p-5 shadow-xs transition-shadow hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-[var(--sd-mint)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sd-leaf)]">
                        {p.category_name}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          outOfStock
                            ? 'bg-red-50 text-red-700'
                            : 'bg-emerald-50 text-emerald-800'
                        }`}
                      >
                        {outOfStock ? 'Out of Stock' : `Stock: ${p.stock_quantity}`}
                      </span>
                    </div>

                    <Link href={`/products/${p.id}`} className="mt-3 block">
                      <h3 className="text-lg font-bold text-[var(--sd-forest)] hover:text-[var(--sd-leaf)]">
                        {p.name}
                      </h3>
                    </Link>
                    <p className="text-xs font-medium text-[var(--sd-muted)]">Pack: {unitLabel}</p>
                    {p.description && (
                      <p className="mt-2 line-clamp-2 text-xs text-[var(--sd-muted)]">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 border-t border-[var(--sd-border)] pt-4">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-bold text-[var(--sd-forest)]">
                        ₹{Number(p.effective_price).toFixed(2)}
                      </span>
                      {hasDiscount && (
                        <span className="text-xs text-[var(--sd-muted)] line-through">
                          ₹{Number(p.selling_price).toFixed(2)}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={outOfStock}
                        onClick={() => void handleAddToCart(p)}
                        className="flex-1 rounded-xl bg-[var(--sd-forest)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--sd-leaf)] disabled:cursor-not-allowed disabled:bg-stone-300"
                      >
                        {outOfStock ? 'Out of Stock' : 'Add to Cart'}
                      </button>
                      <Link
                        href={`/products/${p.id}`}
                        className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-2 text-xs font-semibold text-[var(--sd-forest)] hover:bg-[var(--sd-mint)]"
                      >
                        {p.is_subscription_eligible ? 'Subscribe' : 'Details'}
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
