import { Router } from 'express';
import { createStaff, getStaff, updateStaff, deleteStaff } from '../controllers/staffController';
import { getStaffActivity } from '../controllers/activityLogController';
import { protect, authorize, scopeToOrgAndBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createStaffSchema, updateStaffSchema } from '../validations';

const router = Router();

// Only Owners and Managers can manage staff
router.use(protect);
router.use(scopeToOrgAndBranch);
router.use(authorize(UserRole.OWNER, UserRole.MANAGER));

router.route('/')
  .post(validate(createStaffSchema), createStaff)
  .get(getStaff);

router.route('/:id/activity')
  .get(getStaffActivity);

router.route('/:id')
  .put(validate(updateStaffSchema), updateStaff)
  .delete(deleteStaff);

export default router;
