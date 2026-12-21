import { pool } from './pool.js';
import { hashPassword } from '../utils/auth.js';

/**
 * Seeds the initial Super Admin account if it does not already exist.
 */
async function seedSuperAdmin() {
  if (!pool) {
    console.error('ERROR: DATABASE_URL is not set in apps/api/.env.');
    process.exit(1);
  }

  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@smartdairy.local').toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';
  const fullName = process.env.SEED_ADMIN_NAME || 'Smart Dairy Super Admin';

  try {
    const existing = await pool.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [email],
    );

    if (existing.rows.length > 0) {
      console.log(`Super Admin already exists (${email}). Nothing to change.`);
      return;
    }

    const passwordHash = await hashPassword(password);

    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO users (full_name, email, password_hash, role, status, preferred_language)
       VALUES ($1, $2, $3, 'SUPER_ADMIN', 'ACTIVE', 'en')
       RETURNING id`,
      [fullName, email, passwordHash],
    );

    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
       VALUES ($1, 'SUPER_ADMIN', 'SEED_SUPER_ADMIN', 'user', $1, $2)`,
      [inserted.rows[0].id, JSON.stringify({ email })],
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
