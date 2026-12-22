import { Router } from 'express';
import {
  getTables,
  getTable,
  createTable,
  createBatchTables,
  updateTable,
  deleteTable,
  rotateTableToken,
  getTableQrPng,
  getTableQrSheet,
} from '../controllers/tableController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import {
  createTableSchema,
  createBatchTablesSchema,
  updateTableSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router.route('/').get(getTables).post(validate(createTableSchema), createTable);

router.post('/batch', validate(createBatchTablesSchema), createBatchTables);

router.get('/qr-sheet', getTableQrSheet);

router.get('/:id/qr', getTableQrPng);
router.post('/:id/rotate-token', rotateTableToken);

router
  .route('/:id')
  .get(getTable)
  .put(validate(updateTableSchema), updateTable)
  .delete(deleteTable);

export default router;
