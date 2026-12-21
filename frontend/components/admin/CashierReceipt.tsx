"use client";

import React from "react";

export interface CashierReceiptItem {
  name: string;
  quantity: number;
  price: number;
}

export interface CashierReceiptData {
  restaurantName: string;
  branchName: string;
  branchAddress: string;

  orderNumber: string;
  tableNumber: string;

  items: CashierReceiptItem[];

  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  tipAmount?: number;
  totalAmount: number;

  paymentMethod: "Cash" | "Card" | "Transfer";
  cashReceived?: number;
  changeDue?: number;
  cashierName: string;

  createdAt: string;
}

interface CashierReceiptProps {
  receipt: CashierReceiptData;
}

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export default function CashierReceipt({ receipt }: CashierReceiptProps) {
  return (
    <div
      id="cashier-receipt"
      className="hidden print:block print:absolute print:left-0 print:top-0 print:bg-surface-container-lowest print:text-black print:p-2 w-[80mm] mx-auto text-xs font-mono"
    >
      <style jsx global>{`
        @media print {
          @page {
            margin: 0;
            size: auto;
          }

          html,
          body {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          body * {
            visibility: hidden !important;
          }

          #cashier-receipt,
          #cashier-receipt * {
            visibility: visible !important;
          }

          #cashier-receipt {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="text-center space-y-1 pb-3">
        <h1 className="text-base font-bold uppercase">
          {receipt.restaurantName}
        </h1>

        <p>{receipt.branchName}</p>

        <p>{receipt.branchAddress}</p>
      </div>

      <div className="border-t border-b border-black py-2 space-y-1">
        <div className="flex justify-between gap-3">
          <span>Order:</span>
          <span className="font-bold">{receipt.orderNumber}</span>
        </div>

        <div className="flex justify-between gap-3">
          <span>Table:</span>
          <span>{receipt.tableNumber}</span>
        </div>

        <div className="flex justify-between gap-3">
          <span>Cashier:</span>
          <span>{receipt.cashierName}</span>
        </div>

        <div className="flex justify-between gap-3">
          <span>Date:</span>
          <span>{new Date(receipt.createdAt).toLocaleString()}</span>
        </div>
      </div>

      {/* Items */}
      <div className="py-3 border-b border-black space-y-2">
        {receipt.items.map((item, index) => {
          const itemTotal = item.quantity * item.price;

          return (
            <div key={`${item.name}-${index}`}>
              <div className="flex justify-between gap-2">
                <span className="flex-1">{item.name}</span>

                <span>{formatCurrency(itemTotal)}</span>
              </div>

              <div className="text-[10px]">
                {item.quantity} × {formatCurrency(item.price)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals */}
      <div className="py-3 border-b border-black space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>{formatCurrency(receipt.subtotal)}</span>
        </div>

        <div className="flex justify-between">
          <span>Discount:</span>
          <span>- {formatCurrency(receipt.discountAmount)}</span>
        </div>

        <div className="flex justify-between">
          <span>Tax:</span>
          <span>{formatCurrency(receipt.taxAmount)}</span>
        </div>

        {receipt.tipAmount && receipt.tipAmount > 0 && (
          <div className="flex justify-between">
            <span>Tip:</span>
            <span>{formatCurrency(receipt.tipAmount)}</span>
          </div>
        )}

        <div className="flex justify-between font-bold text-sm pt-2 border-t border-black">
          <span>TOTAL:</span>
          <span>{formatCurrency(receipt.totalAmount)}</span>
        </div>
      </div>

      {/* Payment */}
      <div className="py-3 border-b border-black space-y-1">
        <div className="flex justify-between">
          <span>Payment:</span>
          <span className="font-bold">{receipt.paymentMethod}</span>
        </div>

        {receipt.paymentMethod === "Cash" && receipt.cashReceived != null && (
          <>
            <div className="flex justify-between">
              <span>Cash:</span>
              <span>{formatCurrency(receipt.cashReceived)}</span>
            </div>

            <div className="flex justify-between">
              <span>Change:</span>
              <span>{formatCurrency(receipt.changeDue || 0)}</span>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div className="text-center pt-4 space-y-1">
        <p className="font-bold uppercase">Thank you for dining with us!</p>

        <p className="text-[9px]">Powered by Digital Menu</p>
      </div>
    </div>
  );
}
