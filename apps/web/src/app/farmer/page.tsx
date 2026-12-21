'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';
import {
  fetchFarmerDashboard,
  submitFarmerProduct,
  updateFarmerProductStock,
  updateFarmerProfile,
  type FarmerDashboardData,
  type PreferredLanguage,
} from '@/lib/api';
import { FARMER_COPY } from '@/lib/farmerI18n';

type FarmerTab = 'products' | 'orders' | 'profile';

export default function FarmerPortalPage() {
  return (
    <RoleGuard allowedRoles={['FARMER']} portalName="Farmer Portal">
      <FarmerPortalContent />
    </RoleGuard>
  );
}

function FarmerPortalContent() {
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [tab, setTab] = useState<FarmerTab>('products');
  const [data, setData] = useState<FarmerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Submit product form
  const [catId, setCatId] = useState('');
  const [prodName, setProdName] = useState('');
  const [unitQty, setUnitQty] = useState('1');
  const [unitType, setUnitType] = useState<
    'L' | 'ml' | 'kg' | 'g' | 'pieces' | 'bundles' | 'packets' | 'custom'
  >('L');
  const [purchasePrice, setPurchasePrice] = useState('40');
  const [stockQty, setStockQty] = useState('25');

  // Profile form
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [city, setCity] = useState('Kuppam');

  const t = FARMER_COPY[lang];

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFarmerDashboard();
      setData(res);
      if (res.profile) {
        setLang(res.profile.preferred_language);
        setFullName(res.profile.full_name);
        setPhone(res.profile.phone || '');
        setFarmName(res.profile.farm_name);
        setFarmLocation(res.profile.farm_location);
        setCity(res.profile.city);
      }
      if (res.categories.length > 0 && !catId) {
        setCatId(res.categories[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load farmer dashboard.');
    } finally {
      setLoading(false);
    }
  }, [catId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  async function handleSubmitProduct(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await submitFarmerProduct({
        categoryId: catId,
        name: prodName,
        unitType,
        unitQuantity: Number(unitQty),
        proposedPurchasePrice: Number(purchasePrice),
        stockQuantity: Number(stockQty),
      });
      setProdName('');
      setNotice(t.stockActions.awaitingAdmin);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit product.');
    }
  }

  async function handleStockChange(productId: string, nextStock: number) {
    setError(null);
    setNotice(null);
    try {
      await updateFarmerProductStock(productId, Math.max(0, nextStock));
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stock.');
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await updateFarmerProfile({
        fullName,
        phone,
        preferredLanguage: lang,
        farmName,
        farmLocation,
        city,
      });
      setNotice(t.profileSection.savedMsg);
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    }
  }

  const verification = data?.profile?.verification_status || 'PENDING';
  const statusBanner =
    verification === 'APPROVED'
      ? { cls: 'border-emerald-200 bg-emerald-50 text-emerald-900', text: t.statusApproved }
      : verification === 'REJECTED'
        ? { cls: 'border-red-200 bg-red-50 text-red-900', text: t.statusRejected }
        : { cls: 'border-amber-200 bg-amber-50 text-amber-900', text: t.statusPending };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs sm:p-8">
          {/* Top Bar: Health + Instant EN / తెలుగు / हिन्दी Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <SystemHealthBadge />
            <div className="flex items-center gap-1.5 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-1">
              {(
                [
                  { code: 'en', label: 'English' },
                  { code: 'te', label: 'తెలుగు' },
                  { code: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                    lang === item.code
                      ? 'bg-[var(--sd-forest)] text-white'
                      : 'text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-leaf)]">
              {t.badge}
            </span>
            <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)] sm:text-3xl">
              {t.welcome}
            </h1>
            <p className="mt-1 text-sm text-[var(--sd-muted)]">{t.subtitle}</p>
          </div>

          {/* Verification Banner */}
          <div className={`mt-5 rounded-xl border px-4 py-3 text-xs font-semibold ${statusBanner.cls}`}>
            {t.verificationLabel}: {verification} — {statusBanner.text}
          </div>

          {/* KPI Cards */}
          {data && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                <p className="text-xs text-[var(--sd-muted)]">{t.kpis.products}</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  {data.summary.productCount}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                <p className="text-xs text-[var(--sd-muted)]">{t.kpis.orders}</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  {data.summary.orderCount}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-mint)] p-4">
                <p className="text-xs text-[var(--sd-leaf)]">{t.kpis.totalEarnings}</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  ₹{data.summary.totalEarnings.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-mint)] p-4">
                <p className="text-xs text-[var(--sd-leaf)]">{t.kpis.deliveredEarnings}</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  ₹{data.summary.deliveredEarnings.toFixed(2)}
                </p>
              </div>
            </div>
          )}

          {/* Portal Tabs */}
          <div className="mt-6 flex flex-wrap gap-2 border-b border-[var(--sd-border)] pb-3">
            {(
              [
                ['products', t.tabs.products],
                ['orders', t.tabs.orders],
                ['profile', t.tabs.profile],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                  tab === key
                    ? 'bg-[var(--sd-forest)] text-white'
                    : 'bg-[var(--sd-cream)] text-[var(--sd-muted)]'
                }`}
              >
                {label}
              </button>
            ))}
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
            <p className="mt-6 text-sm text-[var(--sd-muted)]">Loading...</p>
          ) : (
            <>
              {/* PRODUCTS & STOCK TAB */}
              {tab === 'products' && data && (
                <div className="mt-6 space-y-6">
                  {verification === 'APPROVED' && (
                    <form
                      onSubmit={handleSubmitProduct}
                      className="grid gap-3 rounded-2xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-5 sm:grid-cols-3"
                    >
                      <div className="sm:col-span-3">
                        <h2 className="text-base font-bold text-[var(--sd-forest)]">
                          {t.productForm.heading}
                        </h2>
                        <p className="text-xs text-[var(--sd-muted)]">{t.productForm.note}</p>
                      </div>

                      <select
                        required
                        value={catId}
                        onChange={(e) => setCatId(e.target.value)}
                        className="rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm"
                      >
                        {data.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        required
                        value={prodName}
                        onChange={(e) => setProdName(e.target.value)}
                        placeholder={t.productForm.name}
                        className="rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm sm:col-span-2"
                      />

                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          required
                          value={unitQty}
                          onChange={(e) => setUnitQty(e.target.value)}
                          placeholder={t.productForm.unitQty}
                          className="w-24 rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm"
                        />
                        <select
                          value={unitType}
                          onChange={(e) => setUnitType(e.target.value as typeof unitType)}
                          className="flex-1 rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm"
                        >
                          {['L', 'ml', 'kg', 'g', 'pieces', 'bundles', 'packets', 'custom'].map(
                            (u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ),
                          )}
                        </select>
                      </div>

                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={purchasePrice}
                        onChange={(e) => setPurchasePrice(e.target.value)}
                        placeholder={t.productForm.purchasePrice}
                        className="rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm"
                      />

                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={stockQty}
                        onChange={(e) => setStockQty(e.target.value)}
                        placeholder={t.productForm.stock}
                        className="rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2.5 text-sm"
                      />

                      <button
                        type="submit"
                        className="rounded-xl bg-[var(--sd-forest)] py-2.5 text-sm font-semibold text-white sm:col-span-3"
                      >
                        {t.productForm.submit}
                      </button>
                    </form>
                  )}

                  <div className="space-y-3">
                    {data.products.map((p) => {
                      const current = Number(p.stock_quantity);
                      return (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--sd-border)] bg-white p-4"
                        >
                          <div>
                            <h3 className="font-bold text-[var(--sd-forest)]">
                              {p.name} ({p.unit_quantity} {p.custom_unit_label || p.unit_type})
                            </h3>
                            <p className="text-xs text-[var(--sd-muted)]">
                              {p.category_name} • ₹{p.purchase_price} •{' '}
                              <span className="font-semibold">
                                {p.status === 'INACTIVE' ? t.stockActions.awaitingAdmin : p.status}
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-[var(--sd-cream)] px-3 py-1.5 text-xs font-semibold">
                              {t.stockActions.stockLabel}: {p.stock_quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleStockChange(p.id, current + 5)}
                              className="rounded-lg bg-[var(--sd-mint)] px-3 py-1.5 text-xs font-semibold text-[var(--sd-forest)]"
                            >
                              {t.stockActions.add5}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStockChange(p.id, current - 5)}
                              className="rounded-lg border border-[var(--sd-border)] px-3 py-1.5 text-xs font-semibold"
                            >
                              {t.stockActions.sub5}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleStockChange(p.id, 0)}
                              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700"
                            >
                              {t.stockActions.markEmpty}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ORDERS & EARNINGS TAB */}
              {tab === 'orders' && data && (
                <div className="mt-6 space-y-3">
                  <h2 className="text-base font-bold text-[var(--sd-forest)]">
                    {t.ordersSection.heading}
                  </h2>
                  {data.orders.length === 0 ? (
                    <p className="text-sm text-[var(--sd-muted)]">{t.ordersSection.empty}</p>
                  ) : (
                    data.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                      >
                        <div>
                          <p className="font-bold text-[var(--sd-forest)]">
                            {ord.order_number} — {ord.product_name_snapshot} ({ord.unit_snapshot})
                          </p>
                          <p className="text-xs text-[var(--sd-muted)]">
                            Qty: {ord.quantity} × ₹{ord.unit_purchase_price} • {ord.order_status}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="block text-[11px] text-[var(--sd-muted)]">
                            {t.ordersSection.earningLabel}
                          </span>
                          <span className="text-base font-bold text-emerald-800">
                            ₹{Number(ord.farmer_earning).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* FARM PROFILE TAB */}
              {tab === 'profile' && (
                <form
                  onSubmit={handleSaveProfile}
                  className="mt-6 max-w-xl space-y-4 rounded-2xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-5"
                >
                  <h2 className="text-base font-bold text-[var(--sd-forest)]">
                    {t.profileSection.heading}
                  </h2>
                  <div>
                    <label className="block text-xs font-semibold">{t.profileSection.fullName}</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">{t.profileSection.phone}</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">{t.profileSection.farmName}</label>
                    <input
                      type="text"
                      required
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold">
                        {t.profileSection.farmLocation}
                      </label>
                      <input
                        type="text"
                        required
                        value={farmLocation}
                        onChange={(e) => setFarmLocation(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold">{t.profileSection.city}</label>
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">{t.profileSection.language}</label>
                    <select
                      value={lang}
                      onChange={(e) => setLang(e.target.value as PreferredLanguage)}
                      className="mt-1 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                    >
                      <option value="en">English</option>
                      <option value="te">తెలుగు (Telugu)</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[var(--sd-forest)] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    {t.profileSection.save}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
  );
}
