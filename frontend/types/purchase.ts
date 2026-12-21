export interface Purchase {
  id: string;
  branchId: string;
  inventoryItemId: string;
  inventoryItemName?: string;
  inventoryItemUnit?: string;
  quantity: number;
  cost: number;
  supplier?: string;
  date: string;
  createdAt: string;
}