import { Router } from 'express';
import { getInventoryItems, getInventoryItemDetail, createInventoryItem, updateInventoryItem, deleteInventoryItem } from '../controllers/inventoryController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createInventoryItemSchema, updateInventoryItemSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));
router.use(scopeToOrgAndBranch);

router.route('/')
  .get(getInventoryItems)
  .post(validate(createInventoryItemSchema), createInventoryItem);

router.route('/:id')
  .get(getInventoryItemDetail)
  .put(validate(updateInventoryItemSchema), updateInventoryItem)
  .delete(deleteInventoryItem);

export default router;
