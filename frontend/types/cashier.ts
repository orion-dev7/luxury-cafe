export type CashierPaymentMethod = "Cash" | "Card" | "Transfer";

export type CashierOrderStatus =
  | "Submitted"
  | "Served"
  | "Completed"
  | "Cancelled";

export interface CashierOrderItem {
  id: string;
  foodId: string;
  name: string;
  quantity: number;
  price: number;
  notes?: string;
  status?: string;
}

export interface CashierOrder {
  id: string;
  orderNumber: string;
  tableNumber: string;
  waiterId?: string | null;
  waiterName: string;
  branchId: string;
  status: CashierOrderStatus;
  billRequested?: boolean;
  orderType?: string;
  items: CashierOrderItem[];
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  createdAt: string;
  paymentMethod?: CashierPaymentMethod;
  paymentBreakdown?: { method: CashierPaymentMethod; amount: number }[];
}

export interface CashierSplitItem {
  itemId: string;
  quantity: number;
}

export interface CashierPayment {
  method: CashierPaymentMethod;
  amount: number;
}