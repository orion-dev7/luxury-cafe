import { Router } from 'express';
import {
  getAdminCategories,
  createCategory,
  getCategoryById,
  updateCategory,
  deleteCategory,
  reorderCategories,
} from '../controllers/categoryController';
import { protect, scopeToBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import { createCategorySchema, updateCategorySchema, reorderCategoriesSchema } from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router.route('/').get(getAdminCategories).post(validate(createCategorySchema), createCategory);

router.patch('/reorder', validate(reorderCategoriesSchema), reorderCategories);

router
  .route('/:categoryId')
  .get(getCategoryById)
  .patch(validate(updateCategorySchema), updateCategory)
  .delete(deleteCategory);

export default router;
