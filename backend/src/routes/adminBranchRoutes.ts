import { Router } from 'express';
import {
  createBranch,
  getBranches,
  getBranchById,
  getBranchQr,
  updateBranch,
  deleteBranch,
  copyMenu,
} from '../controllers/branchController';
import { protect, authorize, scopeToBranch } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validate';
import { OWNER_ONLY } from '../config/permissions';
import {
  createBranchSchema,
  updateBranchSchema,
  copyMenuSchema,
  idParamSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch);

router.route('/').post(authorize(...OWNER_ONLY), validate(createBranchSchema), createBranch).get(getBranches);

router.get('/:id/qr', validate(idParamSchema('id'), 'params'), getBranchQr);

router.post(
  '/:id/copy-menu',
  validate(idParamSchema('id'), 'params'),
  validate(copyMenuSchema),
  copyMenu
);

router
  .route('/:id')
  .get(validate(idParamSchema('id'), 'params'), getBranchById)
  .put(
    authorize(...OWNER_ONLY),
    validate(idParamSchema('id'), 'params'),
    validate(updateBranchSchema),
    updateBranch
  )
  .delete(
    authorize(...OWNER_ONLY),
    validate(idParamSchema('id'), 'params'),
    deleteBranch
  );

export default router;
