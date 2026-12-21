'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';
import {
  adjustProductStock,
  assignOrderDeliveryPartner,
  createAdminCategory,
  createAdminCombo,
  createAdminCoupon,
  createAdminDeliveryPartner,
  createAdminExpense,
  createAdminProduct,
  downloadAdminOrdersCsv,
  fetchAdminAuditLogs,
  fetchAdminCategories,
  fetchAdminCombos,
  fetchAdminCoupons,
  fetchAdminDeliveryPartners,
  fetchAdminExpenses,
  fetchAdminFarmers,
  fetchAdminFinancialReport,
  fetchAdminOrders,
  fetchAdminOverview,
  fetchAdminProducts,
  toggleAdminCombo,
  toggleAdminCoupon,
  updateAdminOrderStatus,
  updateAdminProductStatus,
  updateFarmerVerification,
  updateProductPricing,
  type AdminCategory,
  type AdminCombo,
  type AdminCoupon,
  type AdminDeliveryPartner,
  type AdminExpense,
  type AdminFarmer,
  type AdminOrder,
  type AdminProduct,
  type AuditLogItem,
  type FinancialReport,
} from '@/lib/api';

type AdminTab =
  | 'overview'
  | 'farmers'
  | 'categories'
  | 'products'
  | 'promotions'
  | 'orders'
  | 'delivery'
  | 'reports'
  | 'audit';

export default function AdminPortalPage() {
  return (
    <RoleGuard allowedRoles={['ADMIN', 'SUPER_ADMIN']} portalName="Super Admin Portal">
      <AdminPortalContent />
    </RoleGuard>
  );
}

function AdminPortalContent() {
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
  const [combos, setCombos] = useState<AdminCombo[]>([]);
  const [coupons, setCoupons] = useState<AdminCoupon[]>([]);
  const [expenses, setExpenses] = useState<AdminExpense[]>([]);
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  // Combo form
  const [comboTitle, setComboTitle] = useState('');
  const [comboOfferPrice, setComboOfferPrice] = useState('100');
  const [comboProd1, setComboProd1] = useState('');
  const [comboQty1, setComboQty1] = useState('1');
  const [comboProd2, setComboProd2] = useState('');
  const [comboQty2, setComboQty2] = useState('1');

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [couponVal, setCouponVal] = useState('10');
  const [couponMin, setCouponMin] = useState('100');

  // Expense form
  const [expCategory, setExpCategory] = useState<
    'DELIVERY_FUEL' | 'PACKAGING' | 'CHILLING' | 'WASTAGE' | 'OPERATIONS' | 'MARKETING' | 'OTHER'
  >('DELIVERY_FUEL');
  const [expDesc, setExpDesc] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));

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
      const [ov, fa, ca, pr, or, dp, co, cp, ex, rp, au] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminFarmers(),
        fetchAdminCategories(),
        fetchAdminProducts(),
        fetchAdminOrders(),
        fetchAdminDeliveryPartners(),
        fetchAdminCombos(),
        fetchAdminCoupons(),
        fetchAdminExpenses(),
        fetchAdminFinancialReport(),
        fetchAdminAuditLogs(),
      ]);
      setOverview(ov);
      setFarmers(fa.farmers);
      setCategories(ca.categories);
      setProducts(pr.products);
      setOrders(or.orders);
      setPartners(dp.partners);
      setCombos(co.combos);
      setCoupons(cp.coupons);
      setExpenses(ex.expenses);
      setReport(rp);
      setLogs(au.logs);
      if (ca.categories.length > 0 && !prodCatId) {
        setProdCatId(ca.categories[0].id);
      }
      if (pr.products.length > 0 && !comboProd1) {
        setComboProd1(pr.products[0].id);
        setComboProd2(pr.products[1]?.id || pr.products[0].id);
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

  async function handleCreateCombo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!comboProd1 || !comboProd2 || comboProd1 === comboProd2) {
      setError('Please select two distinct products for a combo offer.');
      return;
    }
    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    try {
      await createAdminCombo({
        title: comboTitle,
        offerPrice: Number(comboOfferPrice),
        startDate: now.toISOString(),
        endDate: nextMonth.toISOString(),
        items: [
          { productId: comboProd1, quantity: Number(comboQty1) },
          { productId: comboProd2, quantity: Number(comboQty2) },
        ],
      });
      setComboTitle('');
      setNotice('Combo offer created and activated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create combo offer.');
    }
  }

  async function handleCreateCoupon(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    try {
      await createAdminCoupon({
        code: couponCode,
        discountType: couponType,
        discountValue: Number(couponVal),
        minOrderAmount: Number(couponMin),
        startDate: now.toISOString(),
        endDate: nextMonth.toISOString(),
      });
      setCouponCode('');
      setNotice('Coupon created.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create coupon.');
    }
  }

  async function handleCreateExpense(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await createAdminExpense({
        category: expCategory,
        description: expDesc,
        amount: Number(expAmt),
        expenseDate: expDate,
      });
      setExpDesc('');
      setExpAmt('');
      setNotice('Business expense recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record expense.');
    }
  }

  const previewMargin = Number(prodSelling || 0) - Number(prodPurchase || 0);

  return (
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
                ['promotions', `Combos & Coupons (${combos.length + coupons.length})`],
                ['orders', `Orders (${orders.length})`],
                ['delivery', `Delivery Team (${partners.length})`],
                ['reports', 'Reports & Profit'],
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

          {/* PROMOTIONS (COMBOS & COUPONS) TAB */}
          {tab === 'promotions' && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              {/* Combo Offers */}
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateCombo}
                  className="space-y-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                >
                  <h2 className="text-sm font-bold text-[var(--sd-forest)]">
                    Create Combo Offer (e.g., Milk + Coconut = ₹100)
                  </h2>
                  <input
                    type="text"
                    required
                    value={comboTitle}
                    onChange={(e) => setComboTitle(e.target.value)}
                    placeholder="Combo Title"
                    className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={comboOfferPrice}
                    onChange={(e) => setComboOfferPrice(e.target.value)}
                    placeholder="Combo Offer Price (₹)"
                    className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={comboProd1}
                      onChange={(e) => setComboProd1(e.target.value)}
                      className="col-span-2 rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (₹{p.selling_price})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={comboQty1}
                      onChange={(e) => setComboQty1(e.target.value)}
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={comboProd2}
                      onChange={(e) => setComboProd2(e.target.value)}
                      className="col-span-2 rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (₹{p.selling_price})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={comboQty2}
                      onChange={(e) => setComboQty2(e.target.value)}
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[var(--sd-forest)] py-2 text-xs font-semibold text-white"
                  >
                    Publish Combo Offer
                  </button>
                </form>

                <div className="space-y-2">
                  {combos.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--sd-border)] bg-white p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[var(--sd-forest)]">{c.title}</p>
                        <p className="text-[var(--sd-muted)]">
                          Offer: ₹{c.offer_price} (Normal: ₹{c.normal_price}) • Margin: ₹
                          {c.expected_margin} • Redeemed: {c.redemption_count}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleAdminCombo(c.id).then(loadData)}
                        className="rounded-lg border border-[var(--sd-border)] px-3 py-1 font-semibold"
                      >
                        {c.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Coupons */}
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateCoupon}
                  className="space-y-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                >
                  <h2 className="text-sm font-bold text-[var(--sd-forest)]">Create Promo Coupon</h2>
                  <input
                    type="text"
                    required
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="Coupon Code (e.g., KUPPAM10)"
                    className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm uppercase"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as typeof couponType)}
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    >
                      <option value="PERCENT">% Percent</option>
                      <option value="FIXED">₹ Fixed</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      required
                      value={couponVal}
                      onChange={(e) => setCouponVal(e.target.value)}
                      placeholder="Value"
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      required
                      value={couponMin}
                      onChange={(e) => setCouponMin(e.target.value)}
                      placeholder="Min Order ₹"
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[var(--sd-forest)] py-2 text-xs font-semibold text-white"
                  >
                    Create Coupon
                  </button>
                </form>

                <div className="space-y-2">
                  {coupons.map((cp) => (
                    <div
                      key={cp.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--sd-border)] bg-white p-3.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[var(--sd-forest)]">{cp.code}</p>
                        <p className="text-[var(--sd-muted)]">
                          {cp.discount_type === 'PERCENT'
                            ? `${cp.discount_value}% OFF`
                            : `₹${cp.discount_value} OFF`}{' '}
                          • Min ₹{cp.min_order_amount} • Used: {cp.redemption_count}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleAdminCoupon(cp.id).then(loadData)}
                        className="rounded-lg border border-[var(--sd-border)] px-3 py-1 font-semibold"
                      >
                        {cp.is_active ? 'Disable' : 'Enable'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* REPORTS & EXPENSES TAB */}
          {tab === 'reports' && report && (
            <div className="mt-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-[var(--sd-forest)]">
                  Financial Control (Revenue vs. Cost vs. Net Profit)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    void downloadAdminOrdersCsv().catch((err) =>
                      setError((err as Error).message),
                    )
                  }
                  className="rounded-xl bg-[var(--sd-forest)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Download Orders CSV (Excel)
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                  <p className="text-xs text-[var(--sd-muted)]">Net Sales Revenue</p>
                  <p className="mt-1 text-xl font-bold text-[var(--sd-forest)]">
                    ₹{report.summary.netSales.toFixed(2)}
                  </p>
                  <p className="text-[11px] text-[var(--sd-muted)]">
                    Discounts: -₹{report.summary.discountTotal.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4">
                  <p className="text-xs text-[var(--sd-muted)]">Product Cost + Expenses</p>
                  <p className="mt-1 text-xl font-bold text-[var(--sd-ink)]">
                    ₹{(report.summary.totalProductCost + report.summary.totalExpenses).toFixed(2)}
                  </p>
                  <p className="text-[11px] text-[var(--sd-muted)]">
                    Expenses: ₹{report.summary.totalExpenses.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-mint)] p-4">
                  <p className="text-xs text-[var(--sd-leaf)]">Gross Product Profit</p>
                  <p className="mt-1 text-xl font-bold text-[var(--sd-forest)]">
                    ₹{report.summary.grossProfit.toFixed(2)}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-4 ${
                    report.summary.netProfit >= 0
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-red-200 bg-red-50'
                  }`}
                >
                  <p className="text-xs font-semibold">True Net Profit</p>
                  <p className="mt-1 text-xl font-bold">
                    ₹{report.summary.netProfit.toFixed(2)}
                  </p>
                  <p className="text-[11px]">
                    Active Subs: {report.summary.activeSubscriptions} • Wastage:{' '}
                    {report.summary.wastageUnits}
                  </p>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={handleCreateExpense}
                  className="space-y-3 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
                >
                  <h3 className="text-sm font-bold text-[var(--sd-forest)]">
                    Record Business Expense
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as typeof expCategory)}
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-2 text-xs"
                    >
                      {[
                        'DELIVERY_FUEL',
                        'PACKAGING',
                        'CHILLING',
                        'WASTAGE',
                        'OPERATIONS',
                        'MARKETING',
                        'OTHER',
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      required
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      className="rounded-lg border border-[var(--sd-border)] bg-white px-2.5 py-2 text-xs"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    placeholder="Expense description (e.g., Morning rider petrol)"
                    className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={expAmt}
                    onChange={(e) => setExpAmt(e.target.value)}
                    placeholder="Amount (₹)"
                    className="w-full rounded-lg border border-[var(--sd-border)] bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[var(--sd-forest)] py-2 text-xs font-semibold text-white"
                  >
                    Save Expense
                  </button>
                </form>

                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-[var(--sd-forest)]">Recent Expenses</h3>
                  {expenses.length === 0 ? (
                    <p className="text-xs text-[var(--sd-muted)]">No expenses recorded yet.</p>
                  ) : (
                    expenses.slice(0, 8).map((ex) => (
                      <div
                        key={ex.id}
                        className="flex justify-between rounded-xl border border-[var(--sd-border)] bg-white p-3 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[var(--sd-forest)]">
                            {ex.category}
                          </span>{' '}
                          — {ex.description}
                        </div>
                        <span className="font-bold text-red-700">-₹{ex.amount}</span>
                      </div>
                    ))
                  )}
                </div>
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
  );
}
