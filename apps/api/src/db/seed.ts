import { pool } from './pool.js';
import { env } from '../config/env.js';
import { hashPassword } from '../utils/auth.js';

/**
 * Seeds the initial Super Admin account if it does not already exist.
 * Refuses default/weak credentials when NODE_ENV=production.
 */
async function seedSuperAdmin() {
  if (!pool) {
    console.error('ERROR: DATABASE_URL is not set.');
    process.exit(1);
  }

  const email = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase().trim() || 'admin@smartdairy.local';
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  const fullName = process.env.SEED_ADMIN_NAME || 'Smart Dairy Super Admin';

  if (env.NODE_ENV === 'production') {
    if (!process.env.SEED_ADMIN_EMAIL || email.endsWith('.local')) {
      console.error('ERROR: Set a real SEED_ADMIN_EMAIL for production.');
      process.exit(1);
    }
    if (password.length < 12 || password === 'ChangeMe123!') {
      console.error('ERROR: SEED_ADMIN_PASSWORD must be at least 12 characters and not a default password in production.');
      process.exit(1);
    }
  }

  const effectivePassword = password || 'ChangeMe123!';

  try {
    const existing = await pool.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [email],
    );

    if (existing.rows.length > 0) {
      console.log(`Super Admin already exists (${email}). Nothing to change.`);
      return;
    }

    const passwordHash = await hashPassword(effectivePassword);

    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO users (full_name, email, password_hash, role, status, preferred_language)
       VALUES ($1, $2, $3, 'SUPER_ADMIN', 'ACTIVE', 'en')
       RETURNING id`,
      [fullName, email, passwordHash],
    );

    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, 'SUPER_ADMIN', 'SEED_SUPER_ADMIN', 'user', $2, $3)`,
      [inserted.rows[0].id, String(inserted.rows[0].id), JSON.stringify({ email })],
    );

    console.log(`Created Super Admin account: ${email}`);
  } finally {
    await pool.end();
  }
}

seedSuperAdmin().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
