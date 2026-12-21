'use client';

import Link from 'next/link';
import { useAuth } from '@/components/AuthContext';
import type { UserRole } from '@/lib/api';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  portalName: string;
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, portalName, children }: RoleGuardProps) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="animate-pulse rounded-2xl border border-[var(--sd-border)] bg-white p-8">
          <div className="h-5 w-44 rounded bg-stone-200" />
          <div className="mt-4 h-4 w-72 rounded bg-stone-100" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14">
        <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-8 text-center shadow-xs">
          <h1 className="text-xl font-bold text-[var(--sd-forest)]">Sign in required</h1>
          <p className="mt-2 text-sm text-[var(--sd-muted)]">
            Please sign in with an authorized account to access the {portalName}.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-[var(--sd-forest)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--sd-leaf)]"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-5 py-2.5 text-sm font-semibold text-[var(--sd-forest)]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
          <h1 className="text-xl font-bold text-amber-950">Access Restricted</h1>
          <p className="mt-2 text-sm text-amber-900">
            You are signed in as <strong>{user.role}</strong>, which does not have permission to
            open the {portalName}.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[var(--sd-forest)] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
