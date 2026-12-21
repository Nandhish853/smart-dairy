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

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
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

export function registerUser(payload: {
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  role: 'CUSTOMER' | 'FARMER';
  preferredLanguage: PreferredLanguage;
  farmName?: string;
  farmLocation?: string;
}) {
  return apiRequest<{ user: SafeUser }>('/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginUser(payload: { email: string; password: string }) {
  return apiRequest<{ user: SafeUser }>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function logoutUser() {
  return apiRequest<{ loggedOut: boolean }>('/api/v1/auth/logout', {
    method: 'POST',
  });
}

export function fetchCurrentUser() {
  return apiRequest<{ user: SafeUser; farmerProfile: FarmerProfileSummary | null }>(
    '/api/v1/auth/me',
  );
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
  total_amount: string;
  gross_profit: string;
  created_at: string;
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
