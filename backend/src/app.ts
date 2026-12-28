import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { errorHandler } from './middlewares/errorHandler';
import { requestLogger } from './middlewares/requestLogger';
import { ForbiddenError, NotFoundError } from './utils/errors';
import { authLimiter, webhookLimiter, apiLimiter } from './config/rateLimit';
import { env } from './config/env';
import authRoutes from './routes/authRoutes';
import adminBranchRoutes from './routes/adminBranchRoutes';
import adminStaffRoutes from './routes/adminStaffRoutes';
import adminCategoryRoutes from './routes/adminCategoryRoutes';
import adminFoodRoutes from './routes/adminFoodRoutes';
import adminRestaurantRoutes from './routes/adminRestaurantRoutes';
import adminTableRoutes from './routes/adminTableRoutes';
import adminOrderRoutes from './routes/adminOrderRoutes';
import adminPaymentRoutes from './routes/adminPaymentRoutes';
import adminDashboardRoutes from './routes/adminDashboardRoutes';
import adminReportRoutes from './routes/adminReportRoutes';
import adminNotificationRoutes from './routes/adminNotificationRoutes';
import adminEventRoutes, { sseTicketRouter } from './routes/adminEventRoutes';
import publicMenuRoutes from './routes/publicMenuRoutes';
import publicOrderRoutes from './routes/publicOrderRoutes';
import webhookRoutes from './routes/webhookRoutes';

const app: Express = express();

if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(compression());
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(requestLogger);
app.use('/api', apiLimiter);

// CORS — allowlist from env (comma-separated), loose in dev when unset
const allowedOrigins = (env.CORS_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
  .filter(Boolean);
app.use(
  cors({
    credentials: true,
    origin:
      allowedOrigins.length > 0
        ? (origin, callback) => {
            if (
              !origin ||
              allowedOrigins.includes(origin.trim().replace(/\/+$/, '').toLowerCase())
            ) {
              callback(null, true);
            } else {
              callback(new ForbiddenError('Origin not allowed by CORS policy'));
            }
          }
        : true,
  })
);

// Provider webhooks (Verify.ET HMAC needs the exact raw body, so mount raw
// parsing BEFORE the global JSON parser). A loose limiter runs first.
app.use(
  '/api/webhooks',
  webhookLimiter,
  express.raw({ type: () => true, limit: '2mb' }),
  webhookRoutes
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api/auth/login', authLimiter);

app.get('/api/health', (_req: Request, res: Response) => {
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.status(200).json({
    success: true,
    message: 'API is running',
    uptime: process.uptime(),
    db: dbStates[mongoose.connection.readyState] ?? 'unknown',
    timestamp: new Date().toISOString(),
  });
});

// Public routes
app.use('/api/auth', authRoutes);
app.use('/api/menu', publicMenuRoutes);
app.use('/api/orders', publicOrderRoutes);
app.use('/api/public/orders', publicOrderRoutes);

// Admin routes
app.use('/api/admin/branches', adminBranchRoutes);
app.use('/api/admin/staff', adminStaffRoutes);
app.use('/api/admin/categories', adminCategoryRoutes);
app.use('/api/admin/foods', adminFoodRoutes);
app.use('/api/admin/settings', adminRestaurantRoutes);
app.use('/api/admin/tables', adminTableRoutes);
app.use('/api/admin/orders', adminOrderRoutes);
app.use('/api/admin/payments', adminPaymentRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin/reports', adminReportRoutes);
app.use('/api/admin/notifications', adminNotificationRoutes);
app.use('/api/admin/events', adminEventRoutes);
app.use('/api/admin/sse-ticket', sseTicketRouter);

app.use((req: Request, _res: Response, next: NextFunction) => {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
});

app.use(errorHandler);

export default app;
