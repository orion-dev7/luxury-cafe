import express from 'express';
import {
  getAdminCategories,
  createCategory,
  getCategoryById,
  updateCategory,
  deleteCategory,
  reorderCategories,
} from '../controllers/categoryController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import { createCategorySchema, updateCategorySchema, reorderCategoriesSchema } from '../validations';

const router = express.Router();

router.use(protect, scopeToOrgAndBranch); // All routes here require authentication + branch scope
const manageMenu = authorize(...MENU_MANAGER_ROLES);

router.route('/')
  .get(getAdminCategories)
  .post(manageMenu, validate(createCategorySchema), createCategory);

router.patch('/reorder', manageMenu, validate(reorderCategoriesSchema), reorderCategories);

router.route('/:categoryId')
  .get(getCategoryById)
  .patch(manageMenu, validate(updateCategorySchema), updateCategory)
  .delete(manageMenu, deleteCategory);

export default router;
