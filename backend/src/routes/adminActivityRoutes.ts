import { Router } from 'express';
import { getActivityLogs } from '../controllers/activityLogController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { UserRole } from '../models/User';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));
router.use(scopeToOrgAndBranch);

router.get('/', getActivityLogs);

export default router;