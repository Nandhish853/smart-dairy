import { Pool } from 'pg';
import { env } from '../config/env.js';

export const pool = env.DATABASE_URL
  ? new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
    })
  : null;

export interface DatabaseHealth {
  configured: boolean;
  connected: boolean;
  message: string;
}

/**
 * Checks whether PostgreSQL is configured and reachable.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (!pool) {
    return {
      configured: false,
      connected: false,
      message: 'DATABASE_URL is not set yet (pending Milestone 2 Supabase setup).',
    };
  }

  try {
    await pool.query('SELECT 1');
    return {
      configured: true,
      connected: true,
      message: 'Connected to PostgreSQL.',
    };
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : 'Unknown database error';
    return {
      configured: true,
      connected: false,
      message: `Database connection failed: ${errMsg}`,
    };
  }
}
