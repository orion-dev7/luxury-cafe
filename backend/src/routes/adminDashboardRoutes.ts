import { Router } from 'express';
import { getDashboard, getBranchComparison } from '../controllers/dashboardController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { UserRole } from '../models/User';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER));
router.use(scopeToOrgAndBranch);

router.get('/', getDashboard);
router.get('/branch-stats', getBranchComparison);

export default router;
