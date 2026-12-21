import { Router } from 'express';
import { 
  getTables, 
  getTable, 
  createTable, 
  createBatchTables, 
  updateTable, 
  deleteTable, 
  updateTableStatus,
  assignWaiter
} from '../controllers/tableController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createTableSchema, createBatchTablesSchema, updateTableSchema, updateTableStatusSchema, assignWaiterSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(scopeToOrgAndBranch);

// Routes accessible by all staff (Owner, Manager, Cashier, Waiter)
router.route('/')
  .get(getTables)
  .post(authorize(UserRole.OWNER, UserRole.MANAGER), validate(createTableSchema), createTable);

router.route('/batch')
  .post(authorize(UserRole.OWNER, UserRole.MANAGER), validate(createBatchTablesSchema), createBatchTables);

router.route('/:id')
  .get(getTable)
  .put(authorize(UserRole.OWNER, UserRole.MANAGER), validate(updateTableSchema), updateTable)
  .delete(authorize(UserRole.OWNER, UserRole.MANAGER), deleteTable);

router.route('/:id/status')
  .patch(validate(updateTableStatusSchema), updateTableStatus);

router.route('/:id/assign-waiter')
  .patch(validate(assignWaiterSchema), assignWaiter);

export default router;
