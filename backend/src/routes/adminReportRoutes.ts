import { Router } from 'express';
import { getReports, getTodayReport, exportReportCSV } from '../controllers/reportsController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { ANALYTICS_ROLES } from '../config/permissions';

const router = Router();

router.use(protect, authorize(...ANALYTICS_ROLES), scopeToBranch);

router.get('/export/:type', exportReportCSV);
router.get('/today', getTodayReport);
router.route('/').get(getReports);

export default router;
