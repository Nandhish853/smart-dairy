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

/**
 * Fetches live health status from the Smart Dairy Express backend.
 */
export async function fetchApiHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/v1/health`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`API returned status ${res.status}`);
  }

  return res.json() as Promise<HealthResponse>;
}
