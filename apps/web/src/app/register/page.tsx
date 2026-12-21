'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthContext';
import { registerUser, type PreferredLanguage } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [role, setRole] = useState<'CUSTOMER' | 'FARMER'>('CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>('en');
  const [farmName, setFarmName] = useState('');
  const [farmLocation, setFarmLocation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await registerUser({
        fullName,
        email,
        phone: phone || undefined,
        password,
        role,
        preferredLanguage,
        farmName: role === 'FARMER' ? farmName : undefined,
        farmLocation: role === 'FARMER' ? farmLocation : undefined,
      });
      await refreshUser();
      router.push(role === 'FARMER' ? '/farmer' : '/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-2xl border border-[var(--sd-border)] bg-white p-7 shadow-xs">
        <h1 className="text-2xl font-bold text-[var(--sd-forest)]">Create Smart Dairy Account</h1>
        <p className="mt-1.5 text-sm text-[var(--sd-muted)]">
          Join as a customer in Kuppam or register your farm to supply fresh produce.
        </p>

        {/* Account Type Toggle */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] p-1">
          {(['CUSTOMER', 'FARMER'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                role === r
                  ? 'bg-[var(--sd-forest)] text-white'
                  : 'text-[var(--sd-muted)] hover:text-[var(--sd-forest)]'
              }`}
            >
              {r === 'CUSTOMER' ? 'Customer' : 'Farmer / Supplier'}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-[var(--sd-ink)]">
              Full name
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Ramesh Reddy"
              className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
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
              <label htmlFor="phone" className="block text-sm font-medium text-[var(--sd-ink)]">
                Mobile number (optional)
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
              />
            </div>
          </div>

          {role === 'FARMER' && (
            <div className="space-y-4 rounded-xl border border-[var(--sd-border)] bg-[var(--sd-mint)]/40 p-4">
              <div>
                <label htmlFor="farmName" className="block text-sm font-medium text-[var(--sd-ink)]">
                  Farm / Dairy Name
                </label>
                <input
                  id="farmName"
                  type="text"
                  required
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="e.g., Sri Lakshmi Dairy Farm"
                  className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
                />
              </div>
              <div>
                <label
                  htmlFor="farmLocation"
                  className="block text-sm font-medium text-[var(--sd-ink)]"
                >
                  Village / Farm Location
                </label>
                <input
                  id="farmLocation"
                  type="text"
                  required
                  value={farmLocation}
                  onChange={(e) => setFarmLocation(e.target.value)}
                  placeholder="e.g., Gudupalle Road, Kuppam"
                  className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
                />
              </div>
              <div>
                <label htmlFor="lang" className="block text-sm font-medium text-[var(--sd-ink)]">
                  Preferred Language
                </label>
                <select
                  id="lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as PreferredLanguage)}
                  className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
                >
                  <option value="en">English</option>
                  <option value="te">తెలుగు (Telugu)</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </div>
            </div>
          )}

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-[var(--sd-ink)]">
              Password (minimum 8 characters)
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="mt-1.5 w-full rounded-xl border border-[var(--sd-border)] bg-[var(--sd-cream)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sd-leaf)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[var(--sd-forest)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sd-leaf)] disabled:opacity-60"
          >
            {submitting
              ? 'Creating account...'
              : role === 'FARMER'
                ? 'Register Farm Account'
                : 'Create Customer Account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--sd-muted)]">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-[var(--sd-leaf)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
