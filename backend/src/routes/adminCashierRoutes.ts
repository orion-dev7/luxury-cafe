import { Router } from 'express';
import { getCurrentShift, openShift, closeShift, pingCashier, getShiftHistory, getShiftDetail } from '../controllers/cashierController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { openShiftSchema, closeShiftSchema, pingCashierSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.WAITER)); // Waiters need to ping

router.get('/shift', getCurrentShift);
router.post('/shift/open', validate(openShiftSchema), openShift);
router.post('/shift/close', validate(closeShiftSchema), closeShift);
router.post('/ping', validate(pingCashierSchema), pingCashier);
router.get('/shifts', getShiftHistory);
router.get('/shifts/:id', getShiftDetail);

export default router;
