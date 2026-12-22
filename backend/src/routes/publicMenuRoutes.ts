import express from 'express';
import { getCompleteMenu, getPublicBranches, resolvePublicTable } from '../controllers/menuController';
import { getPublicCategories } from '../controllers/categoryController';
import { getPublicFoods, getPublicFoodDetail } from '../controllers/foodController';
import { getPublicRestaurantInfo } from '../controllers/restaurantController';

const router = express.Router();

router.get('/branches', getPublicBranches);
router.get('/table', resolvePublicTable);
router.get('/', getCompleteMenu);
router.get('/categories', getPublicCategories);
router.get('/foods', getPublicFoods);
router.get('/foods/:foodId', getPublicFoodDetail);
router.get('/restaurant', getPublicRestaurantInfo);

export default router;
