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
