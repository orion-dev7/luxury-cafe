import { Request, Response } from 'express';
import Food from '../models/Food';
import { enrichFoodsForMenu, enrichFoodForMenu } from '../utils/menuEnrichment';
import Category from '../models/Category';
import cloudinary from '../utils/cloudinary';
import { logActivity } from '../utils/activityLogger';
import { isValidObjectId } from '../utils/validObjectId';

// Helper to extract public ID from Cloudinary URL
const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`; // match the folder name in cloudinary config
};

// @desc    Get all foods for admin
// @route   GET /api/admin/foods
// @access  Private
export const getAdminFoods = async (req: Request, res: Response) => {
  try {
    const { categoryId } = req.query;
    const filter: any = {};
    if (categoryId) filter.categoryId = categoryId;
    if (req.branchId) {
      filter.branchId = req.branchId;
    }
    
    const foods = await Food.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: foods });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a food item
// @route   POST /api/admin/foods
// @access  Private
export const createFood = async (req: Request, res: Response) => {
  try {
    const { name, price, categoryId } = req.body;
    
    if (!name || price === undefined || !categoryId) {
      return res.status(400).json({ success: false, message: 'Name, price, and categoryId are required' });
    }

    const category = await Category.findById(categoryId);
    if (!category) {
      return res.status(400).json({ success: false, message: 'Invalid category' });
    }

    const branchId = req.branchId;
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Branch ID is required' });
    }

    const foodData = { ...req.body, branchId };
    const food = await Food.create(foodData);
    await logActivity(req, 'CREATE', 'FOOD', food._id.toString(), `Added food \"${name}\" at ${price} ETB`);
    res.status(201).json({ success: true, data: food });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get single food
// @route   GET /api/admin/foods/:foodId
// @access  Private
export const getFoodById = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, branchId: req.branchId });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }
    res.status(200).json({ success: true, data: food });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update food
// @route   PATCH /api/admin/foods/:foodId
// @access  Private
export const updateFood = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOneAndUpdate(
      { _id: req.params.foodId, branchId: req.branchId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }
    
    await logActivity(req, 'UPDATE', 'FOOD', food._id.toString(), `Updated food \"${food.name}\"`);
    res.status(200).json({ success: true, data: food });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete food
// @route   DELETE /api/admin/foods/:foodId
// @access  Private
export const deleteFood = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, branchId: req.branchId });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    // Optional: Delete images from Cloudinary if they exist
    if (food.imageUrls && food.imageUrls.length > 0) {
      for (const url of food.imageUrls) {
        try {
          const publicId = getCloudinaryPublicId(url);
          await cloudinary.uploader.destroy(publicId);
        } catch (err) {
          console.error('Error deleting image from Cloudinary', err);
        }
      }
    }

    await food.deleteOne();
    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Change food availability
// @route   PATCH /api/admin/foods/:foodId/availability
// @access  Private
export const changeFoodAvailability = async (req: Request, res: Response) => {
  try {
    const { isAvailable } = req.body;
    if (typeof isAvailable !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isAvailable boolean is required' });
    }

    const food = await Food.findOneAndUpdate(
      { _id: req.params.foodId, branchId: req.branchId },
      { isAvailable },
      { returnDocument: 'after' }
    );
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    res.status(200).json({ success: true, data: { id: food._id, isAvailable: food.isAvailable } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload or replace food image
// @route   POST /api/admin/foods/:foodId/image
// @access  Private
export const uploadFoodImage = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, branchId: req.branchId });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    const files = req.files as Express.Multer.File[];
    // files might be empty if the user just deleted some existing images and didn't add new ones.
    
    // existingImageUrls is a list of existing Cloudinary URLs the user wants to keep.
    let keptUrls: string[] = [];
    if (req.body.existingImageUrls) {
      if (Array.isArray(req.body.existingImageUrls)) {
        keptUrls = req.body.existingImageUrls;
      } else {
        keptUrls = [req.body.existingImageUrls]; // If only one URL was sent
      }
    }

    // Delete old images that are NOT in keptUrls
    if (food.imageUrls && food.imageUrls.length > 0) {
      const urlsToDelete = food.imageUrls.filter(url => !keptUrls.includes(url));
      for (const url of urlsToDelete) {
        try {
          const publicId = getCloudinaryPublicId(url);
          await cloudinary.uploader.destroy(publicId);
        } catch (err) {
          console.error('Error deleting old image', err);
        }
      }
    }

    const newUrls = files ? files.map(file => file.path) : [];
    food.imageUrls = [...keptUrls, ...newUrls]; // Combined Cloudinary URLs
    await food.save();

    res.status(200).json({ success: true, data: { id: food._id, imageUrls: food.imageUrls } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete food image
// @route   DELETE /api/admin/foods/:foodId/image
// @access  Private
export const deleteFoodImage = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({ _id: req.params.foodId, branchId: req.branchId });
    if (!food || !food.imageUrls || food.imageUrls.length === 0) {
      return res.status(404).json({ success: false, message: 'Food or images not found' });
    }

    for (const url of food.imageUrls) {
      try {
        const publicId = getCloudinaryPublicId(url);
        await cloudinary.uploader.destroy(publicId);
      } catch (err) {
        console.error('Error deleting image from Cloudinary', err);
      }
    }

    food.imageUrls = [];
    await food.save();

    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// --- PUBLIC ROUTES ---

// @desc    Get public foods
// @route   GET /api/menu/foods
// @access  Public
export const getPublicFoods = async (req: Request, res: Response) => {
  try {
    const { categoryId, search, availability } = req.query;
    
    // Base filter: normally we only show available foods, but API spec says it can be configured
    // Wait, API spec: "when true, returns only currently available items; unavailable items are omitted by default in normal browsing."
    let filter: any = {};
    
    // If availability is not explicitly passed or passed as 'true', we only show available items.
    // Wait, spec: "availability (boolean, optional) — when true, returns only currently available items; unavailable items are omitted by default in normal browsing."
    // Let's assume public menu always hides unavailable unless told otherwise (e.g., admin preview) or actually we can just default to showing all since unavailable ones might show 'Unavailable Today'. 
    // Spec: "When an item is unavailable, customers can still see the item with an appropriate status such as: Unavailable Today"
    // Wait, the query param spec says: "unavailable items are omitted by default in normal browsing". Wait, the project scope says "When an item is unavailable, customers can still see the item with an appropriate status". Let's show all items by default.
    if (availability === 'true') {
      filter.isAvailable = true;
    }

    if (categoryId) filter.categoryId = categoryId;
    if (req.query.branchId && isValidObjectId(req.query.branchId)) filter.branchId = req.query.branchId;
    
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const foods = await Food.find(filter).sort({ isPopular: -1, createdAt: -1 }).lean();
    res.status(200).json({ success: true, data: enrichFoodsForMenu(foods) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get single food detail
// @route   GET /api/menu/foods/:foodId
// @access  Public
export const getPublicFoodDetail = async (req: Request, res: Response) => {
  try {
    const filter: any = { _id: req.params.foodId };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }
    const food = await Food.findOne(filter).lean(); // using lean for performance on public endpoints
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    // activePromotion integration will be added later when Promotions module is built
    const result = {
      ...enrichFoodForMenu(food),
      activePromotion: null, // placeholder
    };

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
