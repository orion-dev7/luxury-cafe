"use client";

import type { PublicOrder } from "@/types";
import { buildReceiptOrderView } from "@/lib/receipt";
import ReceiptLayout from "./ReceiptLayout";

interface PrintableReceiptProps {
  order: PublicOrder;
}

/**
 * Thermal receipt (print-only). Hidden on screen; the order page's
 * "Print receipt" button (or `?print=1` auto-print) triggers window.print()
 * and the print CSS isolates `.print-isolated.thermal-receipt`.
 */
export default function PrintableReceipt({ order }: PrintableReceiptProps) {
  return (
    <ReceiptLayout
      order={buildReceiptOrderView(order)}
      className="thermal-receipt print-isolated hidden print:block"
    />
  );
}
