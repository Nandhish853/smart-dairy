import Link from 'next/link';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';

const PORTALS = [
  {
    title: 'Customer Storefront',
    href: '/',
    badge: 'Milestone 4',
    description:
      'Browse fresh milk, vegetables, coconuts, eggs, and farm products. Order once or set up Weekly, 15-day, and Monthly subscriptions.',
  },
  {
    title: 'Farmer Portal',
    href: '/farmer',
    badge: 'Milestone 5',
    description:
      'Simple interface in Telugu, English, and Hindi for farmers to manage product availability, stock, orders, and earnings.',
  },
  {
    title: 'Super Admin Portal',
    href: '/admin',
    badge: 'Milestone 3',
    description:
      'Full control over dynamic categories, products, purchase vs. selling prices, profit margins, farmer approvals, and audit logs.',
  },
  {
    title: 'Delivery Team Portal',
    href: '/delivery',
    badge: 'Milestone 6',
    description:
      'Mobile-ready route list with assigned orders, customer delivery addresses, and Out for Delivery / Delivered status updates.',
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Hero Section */}
      <section className="rounded-3xl border border-[var(--sd-border)] bg-white p-7 shadow-sm sm:p-12">
        <div className="mb-5">
          <SystemHealthBadge />
        </div>

        <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-[var(--sd-forest)] sm:text-5xl">
          Fresh milk & farm produce, direct from Kuppam farmers to your doorstep.
        </h1>

        <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--sd-muted)] sm:text-lg">
          Smart Dairy is an agricultural commerce platform built to empower local farmers and
          deliver reliable, fresh daily essentials to households, shops, and restaurants.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/admin"
            className="rounded-xl bg-[var(--sd-forest)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sd-leaf)]"
          >
            Open Super Admin Portal
          </Link>
          <Link
            href="/farmer"
            className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-5 py-3 text-sm font-semibold text-[var(--sd-forest)] transition-colors hover:bg-[var(--sd-mint)]"
          >
            Open Farmer Portal (తెలుగు / EN / हिं)
          </Link>
        </div>
      </section>

      {/* Dynamic Catalogue Notice (Honest Milestone 1 State) */}
      <section className="mt-8 rounded-2xl border border-dashed border-[var(--sd-border)] bg-[var(--sd-mint)]/50 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-[var(--sd-forest)]">
              Dynamic Product Catalogue (Milestone 1 Foundation Active)
            </h2>
            <p className="mt-1 text-sm text-[var(--sd-muted)]">
              Products and categories are never hardcoded. Once we connect PostgreSQL in Milestone 2
              and build the Super Admin catalogue manager in Milestone 3, live products added by you
              will appear right here.
            </p>
          </div>
          <span className="shrink-0 self-start rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[var(--sd-leaf)] shadow-xs">
            0 Hardcoded Products
          </span>
        </div>
      </section>

      {/* 4 Portals Overview */}
      <section className="mt-10">
        <h2 className="text-xl font-bold text-[var(--sd-forest)]">Platform Portals</h2>
        <p className="mt-1 text-sm text-[var(--sd-muted)]">
          Four dedicated experiences powered by a single modular backend.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {PORTALS.map((portal) => (
            <Link
              key={portal.title}
              href={portal.href}
              className="group rounded-2xl border border-[var(--sd-border)] bg-white p-6 transition-all hover:border-[var(--sd-leaf)] hover:shadow-md"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-[var(--sd-forest)] group-hover:text-[var(--sd-leaf)]">
                  {portal.title}
                </h3>
                <span className="rounded-full bg-[var(--sd-mint)] px-2.5 py-1 text-xs font-semibold text-[var(--sd-leaf)]">
                  {portal.badge}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--sd-muted)]">
                {portal.description}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
