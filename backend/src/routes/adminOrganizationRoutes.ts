import { Router } from 'express';
import {
  createOrganization,
  getOrganizations,
  getOrganizationById,
  updateOrganization
} from '../controllers/organizationController';
import { protect, authorize } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { UserRole } from '../models/User';
import { createOrganizationSchema, updateOrganizationSchema } from '../validations';

const router = Router();

router.use(protect);

router.route('/')
  .post(authorize(UserRole.OWNER), validate(createOrganizationSchema), createOrganization)
  .get(getOrganizations);

router.route('/:id')
  .get(getOrganizationById)
  .put(authorize(UserRole.OWNER), validate(updateOrganizationSchema), updateOrganization);

export default router;

