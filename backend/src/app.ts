import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { errorHandler } from './middlewares/errorHandler';
import { requestLogger } from './middlewares/requestLogger';
import { NotFoundError } from './utils/errors';
import { authLimiter, publicPostLimiter, apiLimiter } from './config/rateLimit';
import { env } from './config/env';
import authRoutes from './routes/authRoutes';
import adminCategoryRoutes from './routes/adminCategoryRoutes';
import adminFoodRoutes from './routes/adminFoodRoutes';
import adminPromotionRoutes from './routes/adminPromotionRoutes';
import adminRestaurantRoutes from './routes/adminRestaurantRoutes';
import adminQrCodeRoutes from './routes/adminQrCodeRoutes';
import adminAnalyticsRoutes from './routes/adminAnalyticsRoutes';
import publicMenuRoutes from './routes/publicMenuRoutes';
import publicAnalyticsRoutes from './routes/publicAnalyticsRoutes';
import publicOrderRoutes from './routes/publicOrderRoutes';
import publicWaiterRoutes from './routes/publicWaiterRoutes';
import adminOrderRoutes from './routes/adminOrderRoutes';
import adminServiceRequestRoutes from './routes/adminServiceRequestRoutes';
import adminOrganizationRoutes from './routes/adminOrganizationRoutes';
import adminBranchRoutes from './routes/adminBranchRoutes';
import adminStaffRoutes from './routes/adminStaffRoutes';
import adminInventoryRoutes from './routes/adminInventoryRoutes';
import adminPurchaseRoutes from './routes/adminPurchaseRoutes';
import adminExpenseRoutes from './routes/adminExpenseRoutes';
import adminTableRoutes from './routes/adminTableRoutes';
import adminSettlementRoutes from './routes/adminSettlementRoutes';
import adminEventRoutes from './routes/adminEventRoutes';
import adminCashierRoutes from './routes/adminCashierRoutes';
import adminReportRoutes from './routes/adminReportRoutes';
import adminDashboardRoutes from './routes/adminDashboardRoutes';
import adminNotificationRoutes from './routes/adminNotificationRoutes';
import adminActivityRoutes from './routes/adminActivityRoutes';
const app: Express = express();

// Render/Vercel terminate TLS and forward the real client IP via
// X-Forwarded-For; without this the rate-limiters key everyone off the
// proxy's IP and express-rate-limit emits ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// Middleware
app.use(compression());
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(requestLogger);
app.use('/api', apiLimiter);

// CORS — allowlist from env (comma-separated), fall back to loose in dev
const allowedOrigins = (env.CORS_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, '').toLowerCase())
  .filter(Boolean);
app.use(
  cors({
    origin:
      allowedOrigins.length > 0
        ? (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin.trim().replace(/\/+$/, '').toLowerCase())) {
              callback(null, true);
            } else {
              callback(new Error(`Origin ${origin} not allowed by CORS_ORIGINS`));
            }
          }
        : true,
  }),
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Tight limits on anonymous/near-anonymous posts (brute force + abuse guards)
app.use('/api/auth/login', authLimiter);
app.use(['/api/waiter-call', '/api/analytics/event', '/api/orders'], publicPostLimiter);

// Basic health check route
app.get('/api/health', (req: Request, res: Response) => {
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.status(200).json({
    success: true,
    message: 'API is running',
    uptime: process.uptime(),
    db: dbStates[mongoose.connection.readyState] ?? 'unknown',
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/admin/organizations', adminOrganizationRoutes);
app.use('/api/admin/branches', adminBranchRoutes);
app.use('/api/admin/staff', adminStaffRoutes);
app.use('/api/admin/categories', adminCategoryRoutes);
app.use('/api/admin/foods', adminFoodRoutes);
app.use('/api/admin/promotions', adminPromotionRoutes);
app.use('/api/admin/settings', adminRestaurantRoutes);
app.use('/api/admin/qrcode', adminQrCodeRoutes);
app.use('/api/admin/analytics', adminAnalyticsRoutes);
app.use('/api/admin/inventory', adminInventoryRoutes);
app.use('/api/admin/purchases', adminPurchaseRoutes);
app.use('/api/admin/expenses', adminExpenseRoutes);
app.use('/api/menu', publicMenuRoutes);
app.use('/api/analytics', publicAnalyticsRoutes);
app.use('/api/orders', publicOrderRoutes);
app.use('/api/waiter-call', publicWaiterRoutes);
app.use('/api/admin/orders', adminOrderRoutes);
app.use('/api/admin/service-requests', adminServiceRequestRoutes);
app.use('/api/admin/tables', adminTableRoutes);
app.use('/api/admin/settlement', adminSettlementRoutes);
app.use('/api/admin/events', adminEventRoutes);
app.use('/api/admin/cashier', adminCashierRoutes);
app.use('/api/admin/reports', adminReportRoutes);
app.use('/api/admin/dashboard', adminDashboardRoutes);
app.use('/api/admin/notifications', adminNotificationRoutes);
app.use('/api/admin/activity', adminActivityRoutes);

// Handle 404 — pass to error handler for consistent formatting
app.use((req: Request, _res: Response, next: NextFunction) => {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
});

// Centralized error handler — MUST be last middleware
app.use(errorHandler);

export default app;
