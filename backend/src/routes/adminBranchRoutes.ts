import { Router } from 'express';
import {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch,
  deleteBranch,
} from '../controllers/branchController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { OWNER_ONLY } from '../config/permissions';
import { createBranchSchema, updateBranchSchema } from '../validations';

const router = Router();

router.use(protect, scopeToBranch);

router.route('/').post(authorize(...OWNER_ONLY), validate(createBranchSchema), createBranch).get(getBranches);

router
  .route('/:id')
  .get(getBranchById)
  .put(authorize(...OWNER_ONLY), validate(updateBranchSchema), updateBranch)
  .delete(authorize(...OWNER_ONLY), deleteBranch);

export default router;
