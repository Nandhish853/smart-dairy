'use client';

import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';

const ADMIN_MODULES = [
  'Farmer Approvals & Verification',
  'Dynamic Categories & Units',
  'Product Catalogue & Stock',
  'Centralized Selling Price & Margin Engine',
  'Combo Offers & Discounts',
  'Order Management & Delivery Assignment',
  'Revenue, Expense & Profit Reports',
  'Role Permissions & Audit Logs',
];

export default function AdminPortalPage() {
  return (
    <RoleGuard allowedRoles={['ADMIN', 'SUPER_ADMIN']} portalName="Super Admin Portal">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-amber)]">
              Super Admin Portal
            </span>
            <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)] sm:text-3xl">
              Business Control Center
            </h1>
          </div>
          <SystemHealthBadge />
        </div>

        <p className="mt-3 max-w-2xl text-sm text-[var(--sd-muted)]">
          Protected role-based administration portal. Authentication and database persistence will
          be enabled in Milestone 2, followed by full Admin controls in Milestone 3.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ADMIN_MODULES.map((mod) => (
            <div
              key={mod}
              className="rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-4"
            >
              <span className="inline-block rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--sd-muted)]">
                Scheduled: Milestone 3
              </span>
              <h2 className="mt-2 text-sm font-semibold text-[var(--sd-forest)]">{mod}</h2>
            </div>
          ))}
        </div>
      </div>
    </div>
    </RoleGuard>
  );
}
