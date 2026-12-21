export type UserRole = 'CUSTOMER' | 'FARMER' | 'DELIVERY' | 'ADMIN' | 'SUPER_ADMIN';
export type UserStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'BLOCKED';
export type PreferredLanguage = 'en' | 'te' | 'hi';

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
  preferredLanguage: PreferredLanguage;
}

export interface FarmerProfileSummary {
  farm_name: string;
  farm_location: string;
  city: string;
  state: string;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface HealthResponse {
  success: boolean;
  data: {
    service: string;
    status: string;
    environment: string;
    timestamp: string;
    database: {
      configured: boolean;
      connected: boolean;
      message: string;
    };
  };
}

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/+$/, '');

// Short-lived access token kept strictly in memory (never written to localStorage)
// as a cross-origin fallback alongside HttpOnly cookies.
let inMemoryAccessToken: string | null = null;

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
    cache: 'no-store',
  });

  const body = (await res.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error?: { message?: string } }
    | null;

  if (!res.ok || !body || !body.success) {
    const message =
      (body && !body.success && body.error?.message) || `Request failed (${res.status})`;
    throw new Error(message);
  }

  return body.data;
}

export async function fetchApiHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/v1/health`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`API returned status ${res.status}`);
  }
  return res.json() as Promise<HealthResponse>;
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role: 'CUSTOMER' | 'FARMER';
  preferredLanguage: PreferredLanguage;
  farmName?: string;
  farmLocation?: string;
}) {
  const data = await apiRequest<{ user: SafeUser; accessToken?: string }>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (data.accessToken) inMemoryAccessToken = data.accessToken;
  return { user: data.user };
}

export async function loginUser(payload: { email: string; password: string }) {
  const data = await apiRequest<{ user: SafeUser; accessToken?: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (data.accessToken) inMemoryAccessToken = data.accessToken;
  return { user: data.user };
}

export async function logoutUser() {
  inMemoryAccessToken = null;
  return apiRequest<{ loggedOut: boolean }>('/api/v1/auth/logout', {
    method: 'POST',
  });
}

export async function fetchCurrentUser() {
  try {
    return await apiRequest<{ user: SafeUser; farmerProfile: FarmerProfileSummary | null }>(
      '/api/v1/auth/me',
    );
  } catch {
    // Try rotating via HttpOnly refresh cookie if in-memory access token is absent
    const refreshed = await apiRequest<{ user: SafeUser; accessToken?: string }>(
      '/api/v1/auth/refresh',
      { method: 'POST' },
    );
    if (refreshed.accessToken) inMemoryAccessToken = refreshed.accessToken;
    return apiRequest<{ user: SafeUser; farmerProfile: FarmerProfileSummary | null }>(
      '/api/v1/auth/me',
    );
  }
}

// --- Super Admin APIs ---

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parent_id: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface AdminProduct {
  id: string;
  category_id: string;
  category_name: string;
  farmer_name: string | null;
  name: string;
  unit_type: string;
  custom_unit_label: string | null;
  unit_quantity: string;
  purchase_price: string;
  selling_price: string;
  discount_price: string | null;
  stock_quantity: string;
  low_stock_threshold: string;
  is_subscription_eligible: boolean;
  status: string;
  margin: {
    effectiveSellingPrice: number;
    grossMarginAmount: number;
    grossMarginPercent: number;
  };
}

export interface AdminFarmer {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  farm_name: string;
  farm_location: string;
  verification_status: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface AdminOrder {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  payment_method: string;
  payment_status: string;
  order_status: string;
  assigned_delivery_id: string | null;
  delivery_partner_name: string | null;
  total_amount: string;
  gross_profit: string;
  created_at: string;
}

export interface AdminDeliveryPartner {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: string;
  vehicle_type: string;
  assigned_zone: string;
  is_available: boolean;
}

export interface AuditLogItem {
  id: string;
  actor_role: string | null;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function fetchAdminOverview() {
  return apiRequest<{
    usersByRole: { role: string; count: string }[];
    farmersByStatus: { verification_status: string; count: string }[];
    products: { total: string; low_stock: string };
    orders: { total_orders: string; revenue: string; gross_profit: string };
  }>('/api/v1/admin/overview');
}

export function fetchAdminFarmers() {
  return apiRequest<{ farmers: AdminFarmer[] }>('/api/v1/admin/farmers');
}

export function updateFarmerVerification(
  userId: string,
  verificationStatus: 'APPROVED' | 'REJECTED' | 'PENDING',
) {
  return apiRequest<{ farmer: unknown }>(`/api/v1/admin/farmers/${userId}/verification`, {
    method: 'PATCH',
    body: JSON.stringify({ verificationStatus }),
  });
}

export function fetchAdminCategories() {
  return apiRequest<{ categories: AdminCategory[] }>('/api/v1/admin/categories');
}

export function createAdminCategory(payload: {
  name: string;
  description?: string;
  parentId?: string | null;
}) {
  return apiRequest<{ category: AdminCategory }>('/api/v1/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminProducts() {
  return apiRequest<{ products: AdminProduct[] }>('/api/v1/admin/products');
}

export function createAdminProduct(payload: {
  categoryId: string;
  name: string;
  description?: string;
  unitType: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'bundles' | 'packets' | 'custom';
  customUnitLabel?: string;
  unitQuantity: number;
  purchasePrice: number;
  sellingPrice: number;
  discountPrice?: number | null;
  stockQuantity: number;
  isSubscriptionEligible: boolean;
}) {
  return apiRequest<{ product: AdminProduct }>('/api/v1/admin/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProductPricing(
  productId: string,
  payload: { purchasePrice: number; sellingPrice: number; discountPrice?: number | null; reason?: string },
) {
  return apiRequest<{ product: AdminProduct }>(`/api/v1/admin/products/${productId}/pricing`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function adjustProductStock(
  productId: string,
  payload: { movementType: 'RESTOCK' | 'WASTAGE' | 'ADJUSTMENT'; quantityDelta: number; notes?: string },
) {
  return apiRequest<{ product: AdminProduct }>(`/api/v1/admin/products/${productId}/stock`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminOrders() {
  return apiRequest<{ orders: AdminOrder[] }>('/api/v1/admin/orders');
}

export function updateAdminOrderStatus(orderId: string, orderStatus: string) {
  return apiRequest<{ order: AdminOrder }>(`/api/v1/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ orderStatus }),
  });
}

export function fetchAdminAuditLogs() {
  return apiRequest<{ logs: AuditLogItem[] }>('/api/v1/admin/audit-logs');
}

// --- Public Storefront APIs ---

export interface StoreCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parent_id: string | null;
}

export interface StoreProduct {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  unit_type: string;
  custom_unit_label: string | null;
  unit_quantity: string;
  selling_price: string;
  discount_price: string | null;
  effective_price: string;
  stock_quantity: string;
  is_subscription_eligible: boolean;
  status: 'ACTIVE' | 'OUT_OF_STOCK';
}

export function fetchStoreCategories() {
  return apiRequest<{ categories: StoreCategory[] }>('/api/v1/store/categories');
}

export function fetchStoreProducts(params?: { categorySlug?: string; q?: string }) {
  const sp = new URLSearchParams();
  if (params?.categorySlug) sp.set('categorySlug', params.categorySlug);
  if (params?.q) sp.set('q', params.q);
  const qs = sp.toString();
  return apiRequest<{ products: StoreProduct[] }>(`/api/v1/store/products${qs ? `?${qs}` : ''}`);
}

export function fetchStoreProduct(id: string) {
  return apiRequest<{ product: StoreProduct }>(`/api/v1/store/products/${id}`);
}

// --- Customer Portal APIs ---

export interface CustomerAddress {
  id: string;
  label: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  pincode: string;
  is_default: boolean;
}

export interface CustomerCartItem {
  product_id: string;
  quantity: string | number;
  name: string;
  unit_type: string;
  custom_unit_label: string | null;
  unit_quantity: string;
  effective_price: string;
  stock_quantity: string;
  status: string;
}

export interface CustomerOrderItem {
  product_id: string | null;
  product_name_snapshot: string;
  unit_snapshot: string;
  quantity: string;
  unit_effective_price: string;
  line_total: string;
}

export interface CustomerOrder {
  id: string;
  order_number: string;
  address_snapshot: CustomerAddress;
  payment_method: 'COD' | 'MANUAL_UPI' | 'ONLINE';
  payment_status: string;
  upi_reference: string | null;
  order_status: string;
  total_amount: string;
  created_at: string;
  items: CustomerOrderItem[];
}

export interface CustomerSubscriptionDelivery {
  id: string;
  scheduled_date: string;
  status: 'SCHEDULED' | 'SKIPPED' | 'DELIVERED' | 'CANCELLED';
}

export interface CustomerSubscription {
  id: string;
  product_name: string;
  unit_type: string;
  custom_unit_label: string | null;
  unit_quantity: string;
  plan_type: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  monthly_mode: 'THIRTY_DAYS' | 'CALENDAR_MONTH';
  delivery_pattern: 'EVERY_DAY' | 'SELECTED_DAYS';
  selected_days: string[];
  quantity: string;
  locked_unit_price: string;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | 'COMPLETED';
  start_date: string;
  end_date: string;
  address_label: string;
  address_line1: string;
  city: string;
  deliveries: CustomerSubscriptionDelivery[];
}

export function fetchCustomerAddresses() {
  return apiRequest<{ addresses: CustomerAddress[] }>('/api/v1/customer/addresses');
}

export function createCustomerAddress(payload: {
  label: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}) {
  return apiRequest<{ address: CustomerAddress }>('/api/v1/customer/addresses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteCustomerAddress(id: string) {
  return apiRequest<{ deleted: boolean }>(`/api/v1/customer/addresses/${id}`, {
    method: 'DELETE',
  });
}

export function fetchCustomerCart() {
  return apiRequest<{ items: CustomerCartItem[] }>('/api/v1/customer/cart');
}

export function upsertCustomerCartItem(productId: string, quantity: number) {
  return apiRequest<{ updated: boolean }>('/api/v1/customer/cart', {
    method: 'PUT',
    body: JSON.stringify({ productId, quantity }),
  });
}

export function removeCustomerCartItem(productId: string) {
  return apiRequest<{ removed: boolean }>(`/api/v1/customer/cart/${productId}`, {
    method: 'DELETE',
  });
}

export function fetchCustomerOrders() {
  return apiRequest<{ orders: CustomerOrder[] }>('/api/v1/customer/orders');
}

export function placeCustomerOrder(payload: {
  addressId: string;
  paymentMethod: 'COD' | 'MANUAL_UPI';
  upiReference?: string;
  couponCode?: string;
  comboItems?: { comboId: string; quantity: number }[];
  items?: { productId: string; quantity: number }[];
}) {
  return apiRequest<{ order: CustomerOrder }>('/api/v1/customer/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function validateCustomerCoupon(payload: {
  couponCode: string;
  subtotal: number;
  hasCombo: boolean;
}) {
  return apiRequest<{ couponCode: string; discountAmount: number; finalTotal: number }>(
    '/api/v1/customer/coupons/validate',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchCustomerSubscriptions() {
  return apiRequest<{ subscriptions: CustomerSubscription[] }>('/api/v1/customer/subscriptions');
}

export function createCustomerSubscription(payload: {
  productId: string;
  addressId: string;
  planType: 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  monthlyMode: 'THIRTY_DAYS' | 'CALENDAR_MONTH';
  deliveryPattern: 'EVERY_DAY' | 'SELECTED_DAYS';
  selectedDays: string[];
  quantity: number;
  startDate: string;
  consentAccepted: true;
}) {
  return apiRequest<{ subscription: CustomerSubscription; scheduledCount: number }>(
    '/api/v1/customer/subscriptions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateSubscriptionStatus(id: string, status: 'ACTIVE' | 'PAUSED' | 'CANCELLED') {
  return apiRequest<{ subscription: CustomerSubscription }>(
    `/api/v1/customer/subscriptions/${id}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export function skipSubscriptionDelivery(subscriptionId: string, deliveryId: string) {
  return apiRequest<{ delivery: CustomerSubscriptionDelivery }>(
    `/api/v1/customer/subscriptions/${subscriptionId}/skip`,
    {
      method: 'POST',
      body: JSON.stringify({ deliveryId }),
    },
  );
}

export function updateAdminProductStatus(
  productId: string,
  status: 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK',
) {
  return apiRequest<{ product: AdminProduct }>(`/api/v1/admin/products/${productId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// --- Farmer Portal APIs ---

export interface FarmerDashboardData {
  profile: {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    preferred_language: PreferredLanguage;
    farm_name: string;
    farm_location: string;
    city: string;
    state: string;
    verification_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  } | null;
  products: {
    id: string;
    category_id: string;
    category_name: string;
    name: string;
    unit_type: string;
    custom_unit_label: string | null;
    unit_quantity: string;
    purchase_price: string;
    stock_quantity: string;
    status: 'ACTIVE' | 'INACTIVE' | 'OUT_OF_STOCK';
  }[];
  orders: {
    id: string;
    order_number: string;
    order_status: string;
    created_at: string;
    product_name_snapshot: string;
    unit_snapshot: string;
    quantity: string;
    unit_purchase_price: string;
    farmer_earning: string;
  }[];
  categories: { id: string; name: string }[];
  summary: {
    productCount: number;
    orderCount: number;
    totalEarnings: number;
    deliveredEarnings: number;
  };
}

export function fetchFarmerDashboard() {
  return apiRequest<FarmerDashboardData>('/api/v1/farmer/dashboard');
}

export function updateFarmerProfile(payload: {
  fullName: string;
  phone?: string;
  preferredLanguage: PreferredLanguage;
  farmName: string;
  farmLocation: string;
  city: string;
}) {
  return apiRequest<{ updated: boolean }>('/api/v1/farmer/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function submitFarmerProduct(payload: {
  categoryId: string;
  name: string;
  unitType: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'bundles' | 'packets' | 'custom';
  unitQuantity: number;
  proposedPurchasePrice: number;
  stockQuantity: number;
}) {
  return apiRequest<{ product: unknown }>('/api/v1/farmer/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateFarmerProductStock(productId: string, stockQuantity: number) {
  return apiRequest<{ product: unknown }>(`/api/v1/farmer/products/${productId}/stock`, {
    method: 'PATCH',
    body: JSON.stringify({ stockQuantity }),
  });
}

// --- Admin Delivery Assignment & Delivery Portal APIs ---

export function fetchAdminDeliveryPartners() {
  return apiRequest<{ partners: AdminDeliveryPartner[] }>('/api/v1/admin/delivery-partners');
}

export function createAdminDeliveryPartner(payload: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  vehicleType: string;
  assignedZone: string;
}) {
  return apiRequest<{ partnerId: string }>('/api/v1/admin/delivery-partners', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function assignOrderDeliveryPartner(orderId: string, deliveryPartnerId: string | null) {
  return apiRequest<{ order: AdminOrder }>(`/api/v1/admin/orders/${orderId}/assign-delivery`, {
    method: 'PATCH',
    body: JSON.stringify({ deliveryPartnerId }),
  });
}

export interface DeliveryOrder {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string | null;
  address_snapshot: CustomerAddress;
  payment_method: 'COD' | 'MANUAL_UPI' | 'ONLINE';
  payment_status: string;
  order_status: string;
  total_amount: string;
  created_at: string;
  updated_at: string;
  items: {
    product_name_snapshot: string;
    unit_snapshot: string;
    quantity: string;
  }[];
}

export function fetchDeliveryOrders() {
  return apiRequest<{ orders: DeliveryOrder[] }>('/api/v1/delivery/orders');
}

export function updateDeliveryOrderStatus(
  orderId: string,
  orderStatus: 'OUT_FOR_DELIVERY' | 'DELIVERED',
  markCodPaid = false,
) {
  return apiRequest<{ order: unknown }>(`/api/v1/delivery/orders/${orderId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ orderStatus, markCodPaid }),
  });
}

// --- Milestone 7: Combos, Coupons, Expenses & Financial Reports ---

export interface StoreCombo {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  offer_price: string;
  normal_price: number;
  savings: number;
  in_stock: boolean;
  items: {
    product_id: string;
    product_name: string;
    quantity: string;
    unit_label: string;
  }[];
}

export interface AdminCombo {
  id: string;
  title: string;
  description: string | null;
  offer_price: string;
  normal_price: number;
  combo_cost: number;
  expected_margin: number;
  start_date: string;
  end_date: string;
  redemption_count: number;
  max_redemptions: number | null;
  is_active: boolean;
  items: { product_name: string; quantity: string; unit_type: string }[];
}

export interface AdminCoupon {
  id: string;
  code: string;
  discount_type: 'PERCENT' | 'FIXED';
  discount_value: string;
  min_order_amount: string;
  max_discount_amount: string | null;
  start_date: string;
  end_date: string;
  redemption_count: number;
  is_active: boolean;
}

export interface AdminExpense {
  id: string;
  category: string;
  description: string;
  amount: string;
  expense_date: string;
}

export interface FinancialReport {
  summary: {
    orderCount: number;
    activeSubscriptions: number;
    grossRevenue: number;
    discountTotal: number;
    netSales: number;
    totalProductCost: number;
    grossProfit: number;
    totalExpenses: number;
    netProfit: number;
    wastageUnits: number;
  };
  dailySales: { day: string; order_count: string; revenue: string; profit: string }[];
}

export function fetchStoreCombos() {
  return apiRequest<{ combos: StoreCombo[] }>('/api/v1/store/combos');
}

export function fetchAdminCombos() {
  return apiRequest<{ combos: AdminCombo[] }>('/api/v1/admin/combos');
}

export function createAdminCombo(payload: {
  title: string;
  description?: string;
  offerPrice: number;
  startDate: string;
  endDate: string;
  maxRedemptions?: number | null;
  perCustomerLimit?: number | null;
  items: { productId: string; quantity: number }[];
}) {
  return apiRequest<{ combo: AdminCombo }>('/api/v1/admin/combos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleAdminCombo(id: string) {
  return apiRequest<{ combo: AdminCombo }>(`/api/v1/admin/combos/${id}/toggle`, {
    method: 'PATCH',
  });
}

export function fetchAdminCoupons() {
  return apiRequest<{ coupons: AdminCoupon[] }>('/api/v1/admin/coupons');
}

export function createAdminCoupon(payload: {
  code: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount?: number | null;
  startDate: string;
  endDate: string;
  maxRedemptions?: number | null;
}) {
  return apiRequest<{ coupon: AdminCoupon }>('/api/v1/admin/coupons', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleAdminCoupon(id: string) {
  return apiRequest<{ coupon: AdminCoupon }>(`/api/v1/admin/coupons/${id}/toggle`, {
    method: 'PATCH',
  });
}

export function fetchAdminExpenses() {
  return apiRequest<{ expenses: AdminExpense[] }>('/api/v1/admin/expenses');
}

export function createAdminExpense(payload: {
  category:
    | 'DELIVERY_FUEL'
    | 'PACKAGING'
    | 'CHILLING'
    | 'WASTAGE'
    | 'OPERATIONS'
    | 'MARKETING'
    | 'OTHER';
  description: string;
  amount: number;
  expenseDate: string;
}) {
  return apiRequest<{ expense: AdminExpense }>('/api/v1/admin/expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminFinancialReport() {
  return apiRequest<FinancialReport>('/api/v1/admin/reports/financial');
}

export async function downloadAdminOrdersCsv() {
  const headers: Record<string, string> = {};
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  const res = await fetch(`${API_BASE}/api/v1/admin/reports/orders.csv`, {
    credentials: 'include',
    headers,
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Could not download CSV report.');
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'smart-dairy-orders-report.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
