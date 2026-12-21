import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './db/pool.js';

const app = express();

// Security headers & CORS
app.use(helmet());
app.use(
  cors({
    origin: env.FRONTEND_URL,
    credentials: true,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Health & system status endpoint
app.get('/api/v1/health', async (_req, res) => {
  const db = await checkDatabaseHealth();
  res.json({
    success: true,
    data: {
      service: 'smart-dairy-api',
      status: 'operational',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
      database: db,
    },
  });
});

// Root route
app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Smart Dairy API v1 is running. Check /api/v1/health for status.',
  });
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'Requested API endpoint was not found.',
    },
  });
});

app.listen(env.PORT, () => {
  console.log(`Smart Dairy API listening on http://localhost:${env.PORT}`);
});
