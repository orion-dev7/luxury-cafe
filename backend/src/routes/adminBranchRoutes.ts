import { Router } from 'express';
import {
  createBranch,
  getBranches,
  getBranchById,
  updateBranch
} from '../controllers/branchController';
import { protect, authorize } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createBranchSchema, updateBranchSchema } from '../validations';

const router = Router();

router.use(protect);

router.route('/')
  .post(authorize(UserRole.OWNER), validate(createBranchSchema), createBranch)
  .get(getBranches);

router.route('/:id')
  .get(getBranchById)
  .put(authorize(UserRole.OWNER), validate(updateBranchSchema), updateBranch);

export default router;
