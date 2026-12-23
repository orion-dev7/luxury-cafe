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
  idParamSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router.route('/').get(getTables).post(validate(createTableSchema), createTable);

router.post('/batch', validate(createBatchTablesSchema), createBatchTables);

router.get('/qr-sheet', getTableQrSheet);

router.get('/:id/qr', validate(idParamSchema('id'), 'params'), getTableQrPng);
router.post('/:id/rotate-token', validate(idParamSchema('id'), 'params'), rotateTableToken);

router
  .route('/:id')
  .get(validate(idParamSchema('id'), 'params'), getTable)
  .put(
    validate(idParamSchema('id'), 'params'),
    validate(updateTableSchema),
    updateTable
  )
  .delete(validate(idParamSchema('id'), 'params'), deleteTable);

export default router;
