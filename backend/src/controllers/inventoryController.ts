import { Request, Response } from 'express';
import InventoryItem from '../models/InventoryItem';
import Purchase from '../models/Purchase';
import Recipe from '../models/Recipe';
import Food from '../models/Food';

type StockLevel = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

function deriveStockLevel(item: {
  currentQuantity: number;
  minQuantity: number;
}): StockLevel {
  if (item.currentQuantity <= 0) return 'OUT_OF_STOCK';
  if (item.currentQuantity <= item.minQuantity) return 'LOW_STOCK';
  return 'IN_STOCK';
}

// @desc    Get all inventory items with derived status + value summary
// @route   GET /api/admin/inventory
// @access  Private
export const getInventoryItems = async (req: Request, res: Response) => {
  try {
    const filter: any = { organizationId: req.organizationId };
    if (req.branchId) filter.branchId = req.branchId;

    const items = await InventoryItem.find(filter);

    const itemIds = items.map((item) => item._id);

    // Best known unit cost = cost of most recent purchase for that item
    const purchases = await Purchase.find({
      organizationId: req.organizationId,
      branchId: req.branchId,
      inventoryItemId: { $in: itemIds },
    })
      .sort({ date: -1 })
      .select('inventoryItemId quantity cost');

    const latestUnitCost: Record<string, number> = {};
    for (const purchase of purchases) {
      const key = String(purchase.inventoryItemId);
      if (latestUnitCost[key] === undefined) {
        latestUnitCost[key] =
          purchase.quantity > 0 ? purchase.cost / purchase.quantity : 0;
      }
    }

    const data = items.map((item) => {
      const status = deriveStockLevel(item);
      const unitCost = latestUnitCost[String(item._id)] ?? 0;
      return {
        ...item.toObject(),
        status,
        unitCost,
        stockValue: item.currentQuantity * unitCost,
      };
    });

    const totalValue = data.reduce((sum, item) => sum + item.stockValue, 0);
    const lowStockItems = data.filter(
      (item) => item.status === 'LOW_STOCK',
    ).length;
    const outOfStockItems = data.filter(
      (item) => item.status === 'OUT_OF_STOCK',
    ).length | 0;
    const unitsInStock = data.reduce(
      (sum, item) => sum + item.currentQuantity,
      0,
    );

    res.status(200).json({
      success: true,
      data,
      summary: {
        totalItems: data.length,
        lowStockItems,
        outOfStockItems,
        unitsInStock,
        totalValue,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a single inventory item with purchases + recipes that use it
// @route   GET /api/admin/inventory/:id
// @access  Private
export const getInventoryItemDetail = async (req: Request, res: Response) => {
  try {
    const item = await InventoryItem.findOne({
      _id: req.params.id,
      organizationId: req.organizationId,
      branchId: req.branchId,
    });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    const purchases = await Purchase.find({
      organizationId: req.organizationId,
      branchId: req.branchId,
      inventoryItemId: item._id,
    })
      .sort({ date: -1 })
      .select('quantity cost supplier date');

    const latestUnitCost =
      purchases.find((p) => p.quantity > 0)?.cost &&
      purchases.length > 0
        ? (() => {
            const newest = purchases.find((p) => p.quantity > 0);
            return newest ? newest.cost / newest.quantity : 0;
          })()
        : 0;

    const recipes = await Recipe.find({
      'ingredients.inventoryItemId': item._id,
    }).populate('foodId', 'name price');

    const recipeRows = await Promise.all(
      recipes.map(async (recipe) => {
        const food = recipe.foodId as unknown as {
          _id: string;
          name: string;
          price: number;
        } | null;

        const ingredientQtys = recipe.ingredients.map((ingredient) => ({
          inventoryItemId: String(ingredient.inventoryItemId),
          quantity: ingredient.quantity,
        }));

        const costRows = await Promise.all(
          ingredientQtys.map(async (ing) => {
            const inventoryItem = await InventoryItem.findById(ing.inventoryItemId).select(
              'name unit',
            );
            const cost = await Purchase.findOne({
              organizationId: req.organizationId,
              branchId: req.branchId,
              inventoryItemId: ing.inventoryItemId,
              quantity: { $gt: 0 },
            })
              .sort({ date: -1 })
              .select('cost quantity');
            const unitCost = cost && cost.quantity > 0 ? cost.cost / cost.quantity : 0;
            return {
              inventoryItemId: ing.inventoryItemId,
              name: inventoryItem?.name ?? 'Unknown',
              unit: inventoryItem?.unit ?? '',
              quantity: ing.quantity,
              unitCost,
              cost: ing.quantity * unitCost,
            };
          }),
        );

        const recipeCost = costRows.reduce((sum, row) => sum + row.cost, 0);

        return {
          recipeId: String(recipe._id),
          foodId: food?._id ?? String(recipe.foodId),
          foodName: food?.name ?? 'Unknown',
          foodPrice: food?.price ?? 0,
          ingredientCount: recipe.ingredients.length,
          cost: recipeCost,
          margin: food?.price ? food.price - recipeCost : null,
          ingredients: costRows,
        };
      }),
    );

    res.status(200).json({
      success: true,
      data: {
        ...item.toObject(),
        status: deriveStockLevel(item),
        unitCost: latestUnitCost,
        stockValue: item.currentQuantity * latestUnitCost,
        purchases,
        recipes: recipeRows,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create an inventory item
// @route   POST /api/admin/inventory
// @access  Private
export const createInventoryItem = async (req: Request, res: Response) => {
  try {
    const { name, currentQuantity, minQuantity, unit } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    const item = await InventoryItem.create({
      organizationId: req.organizationId,
      branchId: req.branchId,
      name,
      currentQuantity: currentQuantity || 0,
      minQuantity: minQuantity || 0,
      unit,
    });

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update an inventory item
// @route   PUT /api/admin/inventory/:id
// @access  Private
export const updateInventoryItem = async (req: Request, res: Response) => {
  try {
    const item = await InventoryItem.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.organizationId, branchId: req.branchId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );

    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete an inventory item
// @route   DELETE /api/admin/inventory/:id
// @access  Private
export const deleteInventoryItem = async (req: Request, res: Response) => {
  try {
    const item = await InventoryItem.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.organizationId,
      branchId: req.branchId
    });

    if (!item) {
      return res.status(404).json({ success: false, message: 'Item not found' });
    }

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
