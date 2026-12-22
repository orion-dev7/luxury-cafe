import { Router } from 'express';
import { getDashboard } from '../controllers/dashboardController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { ANALYTICS_ROLES } from '../config/permissions';

const router = Router();

router.use(protect, authorize(...ANALYTICS_ROLES), scopeToBranch);

router.get('/', getDashboard);

export default router;
