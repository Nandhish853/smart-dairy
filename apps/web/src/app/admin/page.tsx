'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';
import {
  adjustProductStock,
  assignOrderDeliveryPartner,
  createAdminCategory,
  createAdminDeliveryPartner,
  createAdminProduct,
  fetchAdminAuditLogs,
  fetchAdminCategories,
  fetchAdminDeliveryPartners,
  fetchAdminFarmers,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminProducts,
  updateAdminOrderStatus,
  updateAdminProductStatus,
  updateFarmerVerification,
  updateProductPricing,
  type AdminCategory,
  type AdminDeliveryPartner,
  type AdminFarmer,
  type AdminOrder,
  type AdminProduct,
  type AuditLogItem,
} from '@/lib/api';

type AdminTab = 'overview' | 'farmers' | 'categories' | 'products' | 'orders' | 'delivery' | 'audit';

export default function AdminPortalPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof fetchAdminOverview>> | null>(null);
  const [farmers, setFarmers] = useState<AdminFarmer[]>([]);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [partners, setPartners] = useState<AdminDeliveryPartner[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  // Delivery partner form
  const [dpName, setDpName] = useState('');
  const [dpEmail, setDpEmail] = useState('');
  const [dpPhone, setDpPhone] = useState('');
  const [dpPassword, setDpPassword] = useState('');
  const [dpVehicle, setDpVehicle] = useState('Two-Wheeler');
  const [dpZone, setDpZone] = useState('Kuppam Central');

  // Category form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catParentId, setCatParentId] = useState('');

  // Product form
  const [prodName, setProdName] = useState('');
  const [prodCatId, setProdCatId] = useState('');
  const [prodUnitType, setProdUnitType] = useState<
    'L' | 'ml' | 'kg' | 'g' | 'pieces' | 'bundles' | 'packets' | 'custom'
  >('L');
  const [prodUnitQty, setProdUnitQty] = useState('1');
  const [prodPurchase, setProdPurchase] = useState('40');
  const [prodSelling, setProdSelling] = useState('55');
  const [prodStock, setProdStock] = useState('50');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, fa, ca, pr, or, dp, au] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminFarmers(),
        fetchAdminCategories(),
        fetchAdminProducts(),
        fetchAdminOrders(),
        fetchAdminDeliveryPartners(),
        fetchAdminAuditLogs(),
      ]);
      setOverview(ov);
      setFarmers(fa.farmers);
      setCategories(ca.categories);
      setProducts(pr.products);
      setOrders(or.orders);
      setPartners(dp.partners);
      setLogs(au.logs);
      if (ca.categories.length > 0 && !prodCatId) {
        setProdCatId(ca.categories[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, [prodCatId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await createAdminCategory({
        name: catName,
        description: catDesc || undefined,
        parentId: catParentId || null,
      });
      setCatName('');
      setCatDesc('');
      setCatParentId('');
      setNotice('Category created.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  }

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await createAdminProduct({
        categoryId: prodCatId,
        name: prodName,
        unitType: prodUnitType,
        unitQuantity: Number(prodUnitQty),
        purchasePrice: Number(prodPurchase),
        sellingPrice: Number(prodSelling),
        stockQuantity: Number(prodStock),
        isSubscriptionEligible: true,
      });
      setProdName('');
      setNotice('Product created and initial stock recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product.');
    }
  }

  async function handleQuickPriceUpdate(product: AdminProduct) {
    const newPriceStr = window.prompt(
      `Enter new selling price for "${product.name}" (current: ₹${product.selling_price}):`,
      product.selling_price,
    );
    if (!newPriceStr) return;
    const newPrice = Number(newPriceStr);
    if (Number.isNaN(newPrice) || newPrice < 0) return;

    setError(null);
    try {
      await updateProductPricing(product.id, {
        purchasePrice: Number(product.purchase_price),
        sellingPrice: newPrice,
        discountPrice: product.discount_price ? Number(product.discount_price) : null,
      });
      setNotice(`Updated price for ${product.name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update price.');
    }
  }

  async function handleQuickStockAdjust(product: AdminProduct, delta: number) {
    setError(null);
    try {
      await adjustProductStock(product.id, {
        movementType: delta > 0 ? 'RESTOCK' : 'WASTAGE',
        quantityDelta: delta,
        notes: delta > 0 ? 'Admin restock' : 'Admin wastage/deduction',
      });
      setNotice(`Updated stock for ${product.name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to adjust stock.');
    }
  }

  async function handleCreateDeliveryPartner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await createAdminDeliveryPartner({
        fullName: dpName,
        email: dpEmail,
        phone: dpPhone,
        password: dpPassword,
        vehicleType: dpVehicle,
        assignedZone: dpZone,
      });
      setDpName('');
      setDpEmail('');
      setDpPhone('');
      setDpPassword('');
      setNotice('Delivery partner account created.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create delivery partner.');
    }
  }

  const previewMargin = Number(prodSelling || 0) - Number(prodPurchase || 0);

  return (
    <RoleGuard allowedRoles={['ADMIN', 'SUPER_ADMIN']} portalName="Super Admin Portal">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-amber)]">
                Super Admin Portal
              </span>
              <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                Smart Dairy Business Control
              </h1>
            </div>
            <SystemHealthBadge />
          </div>

          {/* Tab Navigation */}
          <div className="mt-6 flex flex-wrap gap-1.5 border-b border-[var(--sd-border)] pb-3">
            {(
              [
                ['overview', 'Overview'],
                ['farmers', `Farmers (${farmers.length})`],
                ['categories', `Categories (${categories.length})`],
                ['products', `Products & Pricing (${products.length})`],
                ['orders', `Orders (${orders.length})`],
                ['delivery', `Delivery Team (${partners.length})`],
                ['audit', 'Audit Logs'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  tab === key
                    ? 'bg-[var(--sd-forest)] text-white'
                    : 'bg-[var(--sd-cream)] text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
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

          {loading && !overview ? (
            <p className="mt-6 text-sm text-[var(--sd-muted)]">Loading control center...</p>
          ) : null}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && overview && (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                <p className="text-xs font-medium text-[var(--sd-muted)]">Total Products</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  {overview.products.total}
                </p>
                <p className="mt-1 text-xs text-amber-700">
                  Low stock: {overview.products.low_stock}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                <p className="text-xs font-medium text-[var(--sd-muted)]">Total Orders</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  {overview.orders.total_orders}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                <p className="text-xs font-medium text-[var(--sd-muted)]">Gross Revenue</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  ₹{Number(overview.orders.revenue).toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-mint)] p-4">
                <p className="text-xs font-medium text-[var(--sd-leaf)]">Gross Profit</p>
                <p className="mt-1 text-2xl font-bold text-[var(--sd-forest)]">
                  ₹{Number(overview.orders.gross_profit).toFixed(2)}
                </p>
              </div>
            </div>
          )}

          {/* FARMERS TAB */}
          {tab === 'farmers' && (
            <div className="mt-6 space-y-3">
              {farmers.length === 0 ? (
                <p className="text-sm text-[var(--sd-muted)]">No farmers registered yet.</p>
              ) : (
                farmers.map((f) => (
                  <div
                    key={f.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                  >
                    <div>
                      <h3 className="font-semibold text-[var(--sd-forest)]">
                        {f.farm_name} — {f.full_name}
                      </h3>
                      <p className="text-xs text-[var(--sd-muted)]">
                        {f.farm_location} • {f.email} {f.phone ? `• ${f.phone}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--sd-forest)]">
                        {f.verification_status}
                      </span>
                      <button
                        type="button"
                        onClick={() => void updateFarmerVerification(f.id, 'APPROVED').then(loadData)}
                        className="rounded-lg bg-[var(--sd-forest)] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateFarmerVerification(f.id, 'REJECTED').then(loadData)}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* CATEGORIES TAB */}
          {tab === 'categories' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateCategory}
                className="space-y-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
              >
                <h2 className="text-sm font-bold text-[var(--sd-forest)]">Add Dynamic Category</h2>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g., Fresh Milk, Vegetables"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <select
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Top-level Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      Subcategory of: {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[var(--sd-forest)] py-2 text-sm font-semibold text-white"
                >
                  Create Category
                </button>
              </form>

              <div className="space-y-2 lg:col-span-2">
                {categories.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--sd-border)] bg-white p-3.5"
                  >
                    <div>
                      <p className="font-semibold text-[var(--sd-forest)]">{c.name}</p>
                      <p className="text-xs text-[var(--sd-muted)]">Slug: {c.slug}</p>
                    </div>
                    <span className="rounded-full bg-[var(--sd-mint)] px-2.5 py-1 text-xs font-semibold text-[var(--sd-leaf)]">
                      {c.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PRODUCTS & PRICING TAB */}
          {tab === 'products' && (
            <div className="mt-6 space-y-6">
              <form
                onSubmit={handleCreateProduct}
                className="grid gap-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4 sm:grid-cols-4"
              >
                <h2 className="text-sm font-bold text-[var(--sd-forest)] sm:col-span-4">
                  Add Product & Set Pricing
                </h2>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product name (e.g., Fresh Cow Milk)"
                  className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  required
                  value={prodCatId}
                  onChange={(e) => setProdCatId(e.target.value)}
                  className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={prodUnitQty}
                    onChange={(e) => setProdUnitQty(e.target.value)}
                    className="w-20 rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-sm"
                  />
                  <select
                    value={prodUnitType}
                    onChange={(e) => setProdUnitType(e.target.value as typeof prodUnitType)}
                    className="flex-1 rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-sm"
                  >
                    {['L', 'ml', 'kg', 'g', 'pieces', 'bundles', 'packets', 'custom'].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodPurchase}
                  onChange={(e) => setProdPurchase(e.target.value)}
                  placeholder="Purchase ₹"
                  className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodSelling}
                  onChange={(e) => setProdSelling(e.target.value)}
                  placeholder="Selling ₹"
                  className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Initial Stock"
                  className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[var(--sd-forest)] px-4 py-2 text-sm font-semibold text-white"
                >
                  Save Product (Margin: ₹{previewMargin.toFixed(2)})
                </button>
              </form>

              <div className="space-y-3">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--sd-border)] bg-white p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-[var(--sd-forest)]">
                          {p.name} ({p.unit_quantity} {p.custom_unit_label || p.unit_type})
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {p.status}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--sd-muted)]">
                        {p.category_name}
                        {p.farmer_name ? ` • Supplier: ${p.farmer_name}` : ''} • Buy ₹
                        {p.purchase_price} → Sell ₹{p.selling_price} •{' '}
                        <strong className="text-emerald-800">
                          Margin ₹{p.margin.grossMarginAmount.toFixed(2)} (
                          {p.margin.grossMarginPercent}%)
                        </strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[var(--sd-cream)] px-2.5 py-1 text-xs font-semibold">
                        Stock: {p.stock_quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void updateAdminProductStatus(
                            p.id,
                            p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
                          ).then(loadData)
                        }
                        className="rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-2.5 py-1 text-xs font-semibold text-[var(--sd-forest)]"
                      >
                        {p.status === 'ACTIVE' ? 'Deactivate' : 'Approve & Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickPriceUpdate(p)}
                        className="rounded-lg border border-[var(--sd-border)] px-2.5 py-1 text-xs font-semibold text-[var(--sd-forest)]"
                      >
                        Edit Price
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickStockAdjust(p, 10)}
                        className="rounded-lg bg-[var(--sd-mint)] px-2.5 py-1 text-xs font-semibold text-[var(--sd-forest)]"
                      >
                        +10 Stock
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickStockAdjust(p, -1)}
                        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700"
                      >
                        -1 Wastage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ORDERS TAB */}
          {tab === 'orders' && (
            <div className="mt-6 space-y-3">
              {orders.length === 0 ? (
                <p className="text-sm text-[var(--sd-muted)]">No customer orders yet.</p>
              ) : (
                orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                  >
                    <div>
                      <p className="font-semibold text-[var(--sd-forest)]">
                        {o.order_number} — {o.customer_name}
                      </p>
                      <p className="text-xs text-[var(--sd-muted)]">
                        Total: ₹{o.total_amount} • Profit: ₹{o.gross_profit} • {o.payment_method} (
                        {o.payment_status})
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={o.assigned_delivery_id || ''}
                        onChange={(e) =>
                          void assignOrderDeliveryPartner(o.id, e.target.value || null).then(
                            loadData,
                          )
                        }
                        className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-1.5 text-xs font-semibold"
                      >
                        <option value="">Unassigned Rider</option>
                        {partners.map((dp) => (
                          <option key={dp.id} value={dp.id}>
                            {dp.full_name} ({dp.assigned_zone})
                          </option>
                        ))}
                      </select>
                      <select
                        value={o.order_status}
                        onChange={(e) =>
                          void updateAdminOrderStatus(o.id, e.target.value).then(loadData)
                        }
                        className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-1.5 text-xs font-semibold"
                      >
                        {['PLACED', 'CONFIRMED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'].map(
                          (st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* DELIVERY TEAM TAB */}
          {tab === 'delivery' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateDeliveryPartner}
                className="space-y-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
              >
                <h2 className="text-sm font-bold text-[var(--sd-forest)]">Add Delivery Partner</h2>
                <input
                  type="text"
                  required
                  value={dpName}
                  onChange={(e) => setDpName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  required
                  value={dpEmail}
                  onChange={(e) => setDpEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="tel"
                  required
                  value={dpPhone}
                  onChange={(e) => setDpPhone(e.target.value)}
                  placeholder="Mobile number"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={dpPassword}
                  onChange={(e) => setDpPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={dpVehicle}
                    onChange={(e) => setDpVehicle(e.target.value)}
                    placeholder="Vehicle"
                    className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={dpZone}
                    onChange={(e) => setDpZone(e.target.value)}
                    placeholder="Zone"
                    className="rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[var(--sd-forest)] py-2 text-sm font-semibold text-white"
                >
                  Create Delivery Account
                </button>
              </form>

              <div className="space-y-2 lg:col-span-2">
                {partners.length === 0 ? (
                  <p className="text-sm text-[var(--sd-muted)]">No delivery partners yet.</p>
                ) : (
                  partners.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--sd-border)] bg-white p-4"
                    >
                      <div>
                        <p className="font-semibold text-[var(--sd-forest)]">{p.full_name}</p>
                        <p className="text-xs text-[var(--sd-muted)]">
                          {p.email} • {p.phone || 'No phone'} • {p.vehicle_type}
                        </p>
                      </div>
                      <span className="rounded-full bg-[var(--sd-mint)] px-3 py-1 text-xs font-semibold text-[var(--sd-leaf)]">
                        Zone: {p.assigned_zone}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* AUDIT LOGS TAB */}
          {tab === 'audit' && (
            <div className="mt-6 space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-3 text-xs"
                >
                  <span className="font-bold text-[var(--sd-forest)]">{log.action}</span> •{' '}
                  <span>{log.entity_type}</span> •{' '}
                  <span className="text-[var(--sd-muted)]">
                    by {log.actor_email || log.actor_role || 'system'} at{' '}
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
