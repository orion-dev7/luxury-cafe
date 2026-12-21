export type InventoryUnit = "kg" | "g" | "L" | "ml" | "piece" | "box" | "pack";

export type InventoryStockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface InventoryItem {
  id: string;
  branchId: string;
  name: string;
  unit: InventoryUnit;

  currentQuantity: number;
  minQuantity: number;

  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export function deriveStockStatus(
  item: Pick<InventoryItem, "currentQuantity" | "minQuantity">,
): InventoryStockStatus {
  if (item.currentQuantity <= 0) return "OUT_OF_STOCK";
  if (item.currentQuantity <= item.minQuantity) return "LOW_STOCK";
  return "IN_STOCK";
}

// Purchase/restock record for an inventory item (from Purchase model).
export interface InventoryPurchaseRecord {
  id: string;
  date: string;
  quantity: number;
  cost: number;
  supplier?: string;
}

// Recipe usage for an inventory item (with cost + margin).
export interface InventoryRecipeUsage {
  recipeId: string;
  foodId?: string;
  foodName: string;
  ingredientCount: number;
  cost: number;
  margin: number | null;
}

// Enriched detail payload returned by GET /api/admin/inventory/:id.
export interface InventoryItemDetail extends InventoryItem {
  status: InventoryStockStatus;
  unitCost: number;
  stockValue: number;
  purchases: InventoryPurchaseRecord[];
  recipes: InventoryRecipeUsage[];
}

export interface InventoryPurchaseRecord {
  id: string;
  date: string;
  quantity: number;
  cost: number;
  supplier?: string;
}

export interface InventoryRecipeUsage {
  recipeId: string;
  foodId?: string;
  foodName: string;
  ingredientCount: number;
  cost: number;
  margin: number | null;
}

export interface InventoryItemDetail extends InventoryItem {
  status: InventoryStockStatus;
  unitCost: number;
  stockValue: number;
  purchases: InventoryPurchaseRecord[];
  recipes: InventoryRecipeUsage[];
}
