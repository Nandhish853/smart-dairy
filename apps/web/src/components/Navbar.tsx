'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

const NAV_ITEMS = [
  { href: '/', label: 'Customer Store' },
  { href: '/farmer', label: 'Farmer Portal' },
  { href: '/admin', label: 'Super Admin' },
  { href: '/delivery', label: 'Delivery Team' },
];

export function Navbar() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--sd-border)] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--sd-forest)] text-sm font-bold text-white shadow-sm">
            SD
          </span>
          <div>
            <span className="block text-base font-bold tracking-tight text-[var(--sd-forest)]">
              Smart Dairy
            </span>
            <span className="block text-[11px] font-medium text-[var(--sd-muted)]">
              Kuppam • Farm to Home
            </span>
          </div>
        </Link>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1.5 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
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

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="rounded-lg border border-[var(--sd-border)] px-3 py-1.5 text-sm font-medium text-[var(--sd-ink)] md:hidden"
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? 'Close' : 'Menu'}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {menuOpen && (
        <nav className="border-t border-[var(--sd-border)] bg-white px-4 py-3 md:hidden">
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
          </div>
        </nav>
      )}
    </header>
  );
}
