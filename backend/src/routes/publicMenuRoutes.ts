import express from 'express';
import { getCompleteMenu } from '../controllers/menuController';
import { getPublicCategories } from '../controllers/categoryController';
import { getPublicFoods, getPublicFoodDetail } from '../controllers/foodController';
import { getPublicPromotions } from '../controllers/promotionController';
import { getPublicRestaurantInfo } from '../controllers/restaurantController';

const router = express.Router();

// Base /api/menu endpoints
router.get('/', getCompleteMenu);

router.get('/categories', getPublicCategories);

router.get('/foods', getPublicFoods);
router.get('/foods/:foodId', getPublicFoodDetail);

router.get('/promotions', getPublicPromotions);
router.get('/restaurant', getPublicRestaurantInfo);

export default router;
