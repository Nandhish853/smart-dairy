'use client';

import { useEffect, useState } from 'react';
import { fetchApiHealth, type HealthResponse } from '@/lib/api';

export function SystemHealthBadge() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function checkHealth() {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchApiHealth();
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach API');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void checkHealth();
  }, []);

  if (loading) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-[var(--sd-border)] bg-white px-4 py-1.5 text-xs font-medium text-[var(--sd-muted)]">
        <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
        Checking backend API connection...
      </div>
    );
  }

  if (error || !health) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-red-200 bg-red-50 px-4 py-1.5 text-xs font-medium text-red-800">
        <span className="h-2 w-2 rounded-full bg-red-500" />
        <span>API Offline ({error || 'Unknown error'})</span>
        <button
          type="button"
          onClick={() => void checkHealth()}
          className="underline hover:text-red-950"
        >
          Retry
        </button>
      </div>
    );
  }

  const dbConnected = health.data.database.connected;

  return (
    <div className="inline-flex flex-wrap items-center gap-2.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-medium text-emerald-900">
      <span className="h-2 w-2 rounded-full bg-emerald-500" />
      <span>Backend API: Operational</span>
      <span className="text-emerald-300">|</span>
      <span className={dbConnected ? 'text-emerald-800' : 'text-amber-800'}>
        Database: {dbConnected ? 'Connected' : 'Pending Milestone 2 Setup'}
      </span>
    </div>
  );
}
