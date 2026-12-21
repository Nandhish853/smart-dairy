'use client';

import { RoleGuard } from '@/components/RoleGuard';
import { SystemHealthBadge } from '@/components/SystemHealthBadge';

export default function DeliveryPortalPage() {
  return (
    <RoleGuard allowedRoles={['DELIVERY']} portalName="Delivery Team Portal">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sd-leaf)]">
              Delivery Team Portal
            </span>
            <h1 className="mt-1 text-2xl font-bold text-[var(--sd-forest)] sm:text-3xl">
              Daily Delivery Route
            </h1>
          </div>
          <SystemHealthBadge />
        </div>

        <p className="mt-3 max-w-2xl text-sm text-[var(--sd-muted)]">
          Delivery partners will log in here (Milestone 6) to view assigned morning/evening orders,
          customer delivery addresses, and update status to Out for Delivery or Delivered.
        </p>

        <div className="mt-8 rounded-xl border border-dashed border-[var(--sd-border)] bg-[var(--sd-cream)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--sd-forest)]">
            No deliveries assigned yet (Milestone 1 Foundation).
          </p>
          <p className="mt-1 text-xs text-[var(--sd-muted)]">
            Only minimal customer information needed for delivery will be shown here.
          </p>
        </div>
      </div>
    </div>
    </RoleGuard>
  );
}
