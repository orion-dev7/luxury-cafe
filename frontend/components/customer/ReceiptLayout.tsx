"use client";

import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import {
  receiptNetTotal,
  receiptPaperWidth,
  selectReceiptItemName,
  selectReceiptOptionName,
  type ReceiptOrderView,
} from "@/lib/receipt";
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  labelOf,
} from "@/lib/labels";

interface ReceiptLayoutProps {
  order: ReceiptOrderView;
  className?: string;
}

/**
 * Shared thermal receipt body used by the customer printable receipt and the
 * admin settings print-profile preview. Every field shown here matches what
 * actually prints.
 */
export default function ReceiptLayout({
  order,
  className = "",
}: ReceiptLayoutProps) {
  const { t } = useLanguage();
  const branch = order.branch;
  const profile = branch?.printProfile;
  const itemLanguage = profile?.itemNameLanguage ?? "en";
  const paperWidth = receiptPaperWidth(profile);
  const showLogo = profile?.showLogo !== false && Boolean(branch?.logoUrl);
  const taxRate = order.taxRate ?? branch?.taxRate ?? 15;
  const net = order.net ?? receiptNetTotal(order.total, order.vat);

  const branchName = t(
    branch?.name || "",
    branch?.nameAm,
    branch?.nameOm,
  );

  return (
    <div
      className={`bg-white p-3 font-mono text-[11px] leading-snug text-black ${className}`}
      style={{ width: `${paperWidth}mm`, maxWidth: "100%" }}
    >
      <style>{`@media print { @page thermal { size: ${paperWidth}mm 297mm; margin: 0; } }`}</style>
      <header className="space-y-1 border-b border-dashed border-black pb-2 text-center">
        {showLogo && (
          // eslint-disable-next-line @next/next/no-img-element -- dynamic remote branch logo in thermal receipt
          <img
            src={branch?.logoUrl ?? ""}
            alt=""
            className="mx-auto mb-1 h-10 w-auto max-w-[70%] object-contain"
          />
        )}
        <p className="text-sm font-black uppercase tracking-wide">
          {profile?.headerText || branchName}
        </p>
        {profile?.headerText && branchName && (
          <p className="text-[10px]">{branchName}</p>
        )}
        {branch?.address && <p className="text-[10px]">{branch.address}</p>}
        {branch?.phone && (
          <p className="text-[10px] tabular-nums">{branch.phone}</p>
        )}
        {branch?.tin && (
          <p className="text-[10px] tabular-nums">
            {t("TIN", "የቲን ቁጥር", "Lakkoofsa TIN")}: {branch.tin}
          </p>
        )}
      </header>

      <section className="space-y-0.5 border-b border-dashed border-black py-2 text-[10px]">
        <div className="flex justify-between gap-2">
          <span>{t("Order", "ትዕዛዝ", "Ajaja")}</span>
          <span className="font-bold tabular-nums">#{order.orderNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{t("Date", "ቀን", "Guyyaa")}</span>
          <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{t("Type", "አይነት", "Gosa")}</span>
          <span>{t(...labelOf(ORDER_TYPE_LABELS, order.orderType))}</span>
        </div>
        {order.orderType === "DINE_IN" && order.tableNumber && (
          <div className="flex justify-between gap-2">
            <span>{t("Table", "ጠረጴዛ", "Minii")}</span>
            <span className="tabular-nums">#{order.tableNumber}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>{t("Customer", "ደንበኛ", "Maamila")}</span>
          <span className="text-right">{order.customerName}</span>
        </div>
        {order.customerPhone && (
          <div className="flex justify-between gap-2">
            <span>{t("Phone", "ስልክ", "Bilbila")}</span>
            <span className="tabular-nums">{order.customerPhone}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>{t("Status", "ሁኔታ", "Haala")}</span>
          <span>{t(...labelOf(ORDER_STATUS_LABELS, order.status))}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>{t("Payment", "ክፍያ", "Kaffaltii")}</span>
          <span>{t(...labelOf(PAYMENT_STATUS_LABELS, order.paymentStatus))}</span>
        </div>
      </section>

      <section className="space-y-1 border-b border-dashed border-black py-2">
        {order.items.map((item) => (
          <div key={item.id} className="space-y-0.5">
            <div className="flex justify-between gap-2">
              <span className="font-semibold">
                <span className="tabular-nums">{item.quantity}</span> ×{" "}
                {selectReceiptItemName(item, itemLanguage)}
              </span>
              <span className="shrink-0 tabular-nums">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
            {item.selectedOptions && item.selectedOptions.length > 0 && (
              <p className="pl-3 text-[9px] text-black/70">
                {item.selectedOptions
                  .map((option) => selectReceiptOptionName(option, itemLanguage))
                  .join(" · ")}
              </p>
            )}
            {item.notes && (
              <p className="pl-3 text-[9px] text-black/70">{item.notes}</p>
            )}
          </div>
        ))}
      </section>

      <section className="space-y-0.5 border-b border-dashed border-black py-2 tabular-nums">
        <div className="flex justify-between gap-2">
          <span>{t("Subtotal", "ድምር", "Ida'ama")}</span>
          <span>{formatCurrency(order.subtotal)}</span>
        </div>
        {order.deliveryFee > 0 && (
          <div className="flex justify-between gap-2">
            <span>
              {t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}
            </span>
            <span>{formatCurrency(order.deliveryFee)}</span>
          </div>
        )}
        <div className="flex justify-between gap-2">
          <span>{t("Net (excl. VAT)", "ያለ ታክስ", "Kaffaltii Alaa VAT")}</span>
          <span>{formatCurrency(net)}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>
            {t("VAT", "ቫት", "VAT")} ({formatNumber(taxRate)}%)
          </span>
          <span>{formatCurrency(order.vat)}</span>
        </div>
        <div className="flex justify-between gap-2 pt-1 text-sm font-black">
          <span>{t("Total", "ጠቅላላ", "Waliigala")}</span>
          <span>{formatCurrency(order.total)}</span>
        </div>
      </section>

      {order.notes && (
        <section className="border-b border-dashed border-black py-2 text-[10px]">
          <p className="font-bold">
            {t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada Ajajaa")}
          </p>
          <p>{order.notes}</p>
        </section>
      )}

      <footer className="pt-2 text-center text-[10px]">
        <p>
          {profile?.footerText ||
            t(
              "Thank you for your order!",
              "እንደገና ይመጡ!",
              "Ajaja keessaniif galatoomaa!",
            )}
        </p>
        <p className="mt-1 text-[9px]">
          {t(
            "VAT included · No service charge",
            "ቫት ተካቷል · የአገልግሎት ክፍያ የለም",
            "VAT keessatti dabalameera · Kaffaltii tajaajilaa hin jiru",
          )}
        </p>
      </footer>
    </div>
  );
}
