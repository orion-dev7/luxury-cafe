import { Router } from 'express';
import { getReports, getTodayReport, exportReportCSV } from '../controllers/reportsController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { UserRole } from '../models/User';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));
router.use(scopeToOrgAndBranch);

router.get('/export/:type', exportReportCSV);
router.get('/today', getTodayReport);
router.route('/')
  .get(getReports);

export default router;