import { Router } from 'express';
import {
  getWaiterDebts,
  settleWaiterCash,
  getHandoverLogs,
  getSettlementFlow,
  getZReport,
} from '../controllers/settlementController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { settleWaiterCashSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

// Managers, Owners, and Cashiers can access settlement endpoints
router.use(authorize(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER));

router.get('/waiter-debts', getWaiterDebts);
router.post('/waiter-debts/settle', validate(settleWaiterCashSchema), settleWaiterCash);
router.get('/handover-logs', getHandoverLogs);
router.get('/flow', getSettlementFlow);
router.get('/z-report', getZReport);

export default router;
