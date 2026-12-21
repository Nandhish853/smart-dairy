'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthContext';
import { loginUser, type UserRole } from '@/lib/api';

function destinationForRole(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return '/admin';
    case 'FARMER':
      return '/farmer';
    case 'DELIVERY':
      return '/delivery';
    default:
      return '/';
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { user } = await loginUser({ email, password });
      await refreshUser();
      router.push(destinationForRole(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-7 shadow-xs">
        <h1 className="text-2xl font-bold text-[var(--sd-forest)]">Sign in to Smart Dairy</h1>
        <p className="mt-1.5 text-sm text-[var(--sd-muted)]">
          Access your Customer, Farmer, Delivery, or Admin account.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-[var(--sd-ink)]">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-[var(--sd-ink)]">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[var(--sd-forest)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sd-leaf)] disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--sd-muted)]">
          New to Smart Dairy?{' '}
          <Link href="/register" className="font-semibold text-[var(--sd-leaf)] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
