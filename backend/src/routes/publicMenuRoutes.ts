import express from 'express';
import { getCompleteMenu, getPublicBranches, resolvePublicTable } from '../controllers/menuController';
import { getPublicCategories } from '../controllers/categoryController';
import { getPublicFoods, getPublicFoodDetail } from '../controllers/foodController';
import { getPublicRestaurantInfo } from '../controllers/restaurantController';
import { validate } from '../middlewares/validate';
import {
  publicMenuQuerySchema,
  publicRestaurantQuerySchema,
  publicBranchQuerySchema,
  publicTableQuerySchema,
  publicFoodsQuerySchema,
  publicFoodDetailParamSchema,
  publicFoodDetailQuerySchema,
} from '../validations';

const router = express.Router();

router.get('/branches', getPublicBranches);
router.get('/table', validate(publicTableQuerySchema, 'query'), resolvePublicTable);
router.get('/', validate(publicMenuQuerySchema, 'query'), getCompleteMenu);
router.get('/categories', validate(publicBranchQuerySchema, 'query'), getPublicCategories);
router.get('/foods', validate(publicFoodsQuerySchema, 'query'), getPublicFoods);
router.get(
  '/foods/:foodId',
  validate(publicFoodDetailParamSchema, 'params'),
  validate(publicFoodDetailQuerySchema, 'query'),
  getPublicFoodDetail
);
router.get(
  '/restaurant',
  validate(publicRestaurantQuerySchema, 'query'),
  getPublicRestaurantInfo
);

export default router;
