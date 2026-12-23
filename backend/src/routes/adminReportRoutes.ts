import { Router } from 'express';
import { getReports, getTodayReport, exportReportCSV } from '../controllers/reportsController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { ANALYTICS_ROLES } from '../config/permissions';
import {
  reportQuerySchema,
  reportExportParamSchema,
  reportExportQuerySchema,
} from '../validations';

const router = Router();

router.use(protect, authorize(...ANALYTICS_ROLES), scopeToBranch);

router.get(
  '/export/:type',
  validate(reportExportParamSchema, 'params'),
  validate(reportExportQuerySchema, 'query'),
  exportReportCSV
);
router.get('/today', validate(reportQuerySchema, 'query'), getTodayReport);
router.route('/').get(validate(reportQuerySchema, 'query'), getReports);

export default router;
