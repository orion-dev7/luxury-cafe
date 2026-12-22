import { Router } from 'express';
import { createStaff, getStaff, updateStaff, deleteStaff } from '../controllers/staffController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { STAFF_MANAGER_ROLES } from '../config/permissions';
import { createStaffSchema, updateStaffSchema } from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...STAFF_MANAGER_ROLES));

router.route('/').post(validate(createStaffSchema), createStaff).get(getStaff);

router
  .route('/:id')
  .put(validate(updateStaffSchema), updateStaff)
  .delete(deleteStaff);

export default router;
