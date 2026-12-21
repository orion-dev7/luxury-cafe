"use client";

import React, { useEffect, useState } from "react";
import { ChefHat } from "lucide-react";
import QRCode from "qrcode";
import { NormalizedOrder } from "@/lib/order";
import { formatCurrency, formatDateTime } from "@/lib/format";

export default function DigitalReceipt({
  order,
  brandName = "DIGITAL MENU",
  tagline = "PREMIUM DIGITAL DINING",
}: {
  order: NormalizedOrder;
  brandName?: string;
  tagline?: string;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const generateQr = async () => {
      try {
        const base = typeof window !== "undefined" ? window.location.origin : "";
        const table = order.tableNumber && order.tableNumber !== "—" ? `?table=${encodeURIComponent(order.tableNumber)}` : "";
        const url = `${base}/${table}`;
        const dataUrl = await QRCode.toDataURL(url, {
          width: 256,
          margin: 1,
          color: { dark: "#111827", light: "#ffffff" },
        });
        if (!cancelled) setQrDataUrl(dataUrl);
      } catch {
        if (!cancelled) setQrDataUrl(null);
      }
    };
    generateQr();
    return () => {
      cancelled = true;
    };
  }, [order.tableNumber]);

  const taxPercent =
    order.taxRate != null && order.taxRate > 0 ? Math.round(order.taxRate * 100) : null;
  const taxLabel = taxPercent != null ? `VAT (${taxPercent}%)` : "VAT";

  return (
    <div className="fixed top-0 left-0 pointer-events-none" style={{ zIndex: -50, opacity: 0.01 }}>
      <div
        id={`digital-receipt-${order.id}`}
        className="w-[400px] bg-white text-black p-8 font-sans border-t-8 border-primary rounded-b-2xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-col items-center justify-center space-y-2 mb-6 border-b-2 border-dashed border-outline-variant pb-6">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-2">
            <ChefHat className="w-8 h-8 text-primary" />
          </div>
          <h1 className="text-2xl font-black tracking-widest uppercase">
            {brandName}
          </h1>
          <p className="text-sm text-on-surface-muted font-semibold tracking-widest">
            {tagline}
          </p>
        </div>

        {/* Meta Info */}
        <div className="space-y-3 mb-6">
          <div className="flex justify-between items-center text-sm">
            <span className="text-on-surface-muted font-medium">Order Number:</span>
            <span className="font-bold">#{order.orderNumber}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-on-surface-muted font-medium">Table:</span>
            <span className="font-bold bg-primary/10 text-primary px-3 py-1 rounded-lg">
              {order.tableNumber}
            </span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-on-surface-muted font-medium">Customer:</span>
            <span className="font-bold">{order.customerName}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-on-surface-muted font-medium">Date:</span>
            <span className="font-bold">
              {formatDateTime(order.createdAt)}
            </span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-on-surface-muted font-medium">Payment:</span>
            <span
              className={`font-bold px-3 py-1 rounded-lg ${
                order.paymentStatus === "Paid"
                  ? "bg-success-container text-on-success-container"
                  : "bg-warning-container text-on-warning-container"
              }`}
            >
              {order.paymentStatus}
            </span>
          </div>
        </div>

        {/* Items List */}
        <div className="border-t-2 border-b-2 border-dashed border-outline-variant py-4 mb-4 space-y-3">
          <div className="flex justify-between items-center text-xs text-on-surface-faint font-bold uppercase mb-2">
            <span>Item</span>
            <span>Total</span>
          </div>
          {order.items.map((item) => (
            <div key={item.key} className="flex justify-between items-start text-sm">
              <div className="font-semibold max-w-[70%]">
                {item.quantity}x {item.name}
                <div className="text-xs text-on-surface-muted mt-0.5">
                  {formatCurrency(item.price)} each
                </div>
              </div>
              <span className="font-bold">
                {formatCurrency(item.total)}
              </span>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="space-y-3 mb-8">
          <div className="flex justify-between items-center text-sm text-on-surface-muted">
            <span>Subtotal</span>
            <span>{formatCurrency(order.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center text-sm text-on-surface-muted">
            <span>{taxLabel}</span>
            <span>{formatCurrency(order.tax)}</span>
          </div>
          <div className="flex justify-between items-center text-xl font-black mt-2 pt-2 border-t-2 border-outline-variant/50">
            <span>TOTAL</span>
            <span className="text-primary">{formatCurrency(order.total)}</span>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center space-y-2 mt-4">
          <p className="text-sm font-bold">Thank you for dining with us!</p>
          <p className="text-xs text-on-surface-faint">Scan QR to visit again</p>
          <div className="mt-4 flex justify-center">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrDataUrl}
                alt="Menu QR code"
                className="w-24 h-24 bg-white rounded-lg shadow-sm"
              />
            ) : (
              <div className="w-24 h-24 bg-surface-container-high rounded-lg" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}