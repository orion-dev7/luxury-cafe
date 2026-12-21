import express from 'express';
import { getAnalytics, getWaiterPerformance, getWaiterOrders, getCashierPerformance } from '../controllers/analyticsController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { ANALYTICS_ROLES, WAITER_SELF_ANALYTICS_ROLES } from '../config/permissions';

const router = express.Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

router.route('/')
  .get(authorize(...ANALYTICS_ROLES), getAnalytics);

router.route('/waiter-performance')
  .get(authorize(...WAITER_SELF_ANALYTICS_ROLES), getWaiterPerformance);

router.route('/waiter-orders')
  .get(authorize(...WAITER_SELF_ANALYTICS_ROLES), getWaiterOrders);

router.route('/cashier-performance')
  .get(authorize(...ANALYTICS_ROLES), getCashierPerformance);

export default router;
