import { Router } from 'express';
import { getPurchases, createPurchase } from '../controllers/purchaseController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createPurchaseSchema } from '../validations';

const router = Router();

router.use(protect);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));
router.use(scopeToOrgAndBranch);

router.route('/')
  .get(getPurchases)
  .post(validate(createPurchaseSchema), createPurchase);

export default router;
