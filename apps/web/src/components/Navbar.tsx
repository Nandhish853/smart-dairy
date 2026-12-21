'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/AuthContext';
import { useCart } from '@/components/CartContext';

const NAV_ITEMS = [
  { href: '/', label: 'Storefront' },
  { href: '/subscriptions', label: 'Subscriptions' },
  { href: '/orders', label: 'Orders' },
  { href: '/farmer', label: 'Farmer' },
  { href: '/admin', label: 'Admin' },
  { href: '/delivery', label: 'Delivery' },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { totalItems } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);

  async function handleLogout() {
    await logout();
    setMenuOpen(false);
    router.push('/');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--sd-border)] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--sd-forest)] text-sm font-bold text-white shadow-sm">
            SD
          </span>
          <div className="whitespace-nowrap">
            <span className="block text-base font-bold tracking-tight text-[var(--sd-forest)]">
              Smart Dairy
            </span>
            <span className="block text-[11px] font-medium text-[var(--sd-muted)]">
              Kuppam • Farm to Home
            </span>
          </div>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[var(--sd-forest)] text-white'
                    : 'text-[var(--sd-muted)] hover:bg-[var(--sd-mint)] hover:text-[var(--sd-forest)]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Desktop auth & cart actions */}
        <div className="hidden shrink-0 items-center gap-2 lg:flex">
          <Link
            href="/cart"
            className="whitespace-nowrap rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3 py-1.5 text-xs font-semibold text-[var(--sd-forest)] hover:bg-[var(--sd-mint)]"
          >
            Cart ({totalItems})
          </Link>
          {loading ? (
            <span className="text-xs text-[var(--sd-muted)]">...</span>
          ) : user ? (
            <>
              <span
                title={`${user.fullName} (${user.role})`}
                className="max-w-[165px] truncate rounded-lg bg-[var(--sd-mint)] px-2.5 py-1.5 text-xs font-semibold text-[var(--sd-forest)]"
              >
                {user.fullName}
              </span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="whitespace-nowrap rounded-lg border border-[var(--sd-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sd-ink)] hover:bg-[var(--sd-cream)]"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--sd-forest)] hover:bg-[var(--sd-mint)]"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="whitespace-nowrap rounded-lg bg-[var(--sd-forest)] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[var(--sd-leaf)]"
              >
                Register
              </Link>
            </>
          )}
        </div>

        {/* Mobile / tablet cart & menu toggle */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/cart"
            className="whitespace-nowrap rounded-lg border border-[var(--sd-border)] bg-[var(--sd-cream)] px-2.5 py-1.5 text-xs font-semibold text-[var(--sd-forest)]"
          >
            Cart ({totalItems})
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="rounded-lg border border-[var(--sd-border)] px-3 py-1.5 text-sm font-medium text-[var(--sd-ink)]"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <nav className="border-t border-[var(--sd-border)] bg-white px-4 py-3 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                    active
                      ? 'bg-[var(--sd-forest)] text-white'
                      : 'text-[var(--sd-ink)] hover:bg-[var(--sd-mint)]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <div className="mt-2 border-t border-[var(--sd-border)] pt-2">
              {user ? (
                <div className="flex items-center justify-between px-1">
                  <span className="truncate text-xs font-semibold text-[var(--sd-forest)]">
                    {user.fullName} ({user.role})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleLogout()}
                    className="shrink-0 rounded-lg border border-[var(--sd-border)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-lg border border-[var(--sd-border)] py-2 text-center text-sm font-medium"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-lg bg-[var(--sd-forest)] py-2 text-center text-sm font-semibold text-white"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
