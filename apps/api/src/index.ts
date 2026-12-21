import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { allowedOrigins, env } from './config/env.js';
import { checkDatabaseHealth } from './db/pool.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { storeRouter } from './modules/store/store.routes.js';
import { customerRouter } from './modules/customer/customer.routes.js';
import { farmerRouter } from './modules/farmer/farmer.routes.js';
import { deliveryRouter } from './modules/delivery/delivery.routes.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from './middleware/auth.js';

const app = express();
app.set('trust proxy', 1);

// Security headers & CORS
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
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

// Authentication, Storefront, Customer, Farmer & Admin routes
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/store', storeRouter);
app.use('/api/v1/customer', customerRouter);
app.use('/api/v1/farmer', farmerRouter);
app.use('/api/v1/delivery', deliveryRouter);
app.use('/api/v1/admin', adminRouter);

// Role-based protected route verification endpoints
app.get(
  '/api/v1/admin/ping',
  requireAuth,
  requireRole('ADMIN', 'SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    res.json({ success: true, data: { portal: 'admin', role: req.user?.role } });
  },
);

app.get(
  '/api/v1/farmer/ping',
  requireAuth,
  requireRole('FARMER'),
  (req: AuthenticatedRequest, res) => {
    res.json({ success: true, data: { portal: 'farmer', role: req.user?.role } });
  },
);

app.get(
  '/api/v1/delivery/ping',
  requireAuth,
  requireRole('DELIVERY'),
  (req: AuthenticatedRequest, res) => {
    res.json({ success: true, data: { portal: 'delivery', role: req.user?.role } });
  },
);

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
