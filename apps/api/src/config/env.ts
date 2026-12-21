import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEFAULT_ACCESS_SECRET = 'dev-local-access-secret-change-me';
const DEFAULT_REFRESH_SECRET = 'dev-local-refresh-secret-change-me';

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(['development', 'staging', 'production']).default('development'),
    FRONTEND_URL: z.string().min(1).default('http://localhost:3000'),
    DATABASE_URL: z.string().optional().default(''),
    JWT_ACCESS_SECRET: z.string().min(16).default(DEFAULT_ACCESS_SECRET),
    JWT_REFRESH_SECRET: z.string().min(16).default(DEFAULT_REFRESH_SECRET),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (!data.DATABASE_URL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'DATABASE_URL is required in production.',
          path: ['DATABASE_URL'],
        });
      }
      if (
        data.JWT_ACCESS_SECRET === DEFAULT_ACCESS_SECRET ||
        data.JWT_ACCESS_SECRET.includes('change-me') ||
        data.JWT_ACCESS_SECRET.includes('dev-local')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'JWT_ACCESS_SECRET must be replaced with a secure production secret.',
          path: ['JWT_ACCESS_SECRET'],
        });
      }
      if (
        data.JWT_REFRESH_SECRET === DEFAULT_REFRESH_SECRET ||
        data.JWT_REFRESH_SECRET.includes('change-me') ||
        data.JWT_REFRESH_SECRET.includes('dev-local')
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'JWT_REFRESH_SECRET must be replaced with a secure production secret.',
          path: ['JWT_REFRESH_SECRET'],
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const allowedOrigins = env.FRONTEND_URL.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);
