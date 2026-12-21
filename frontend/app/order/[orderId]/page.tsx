"use client";

import { useEffect, useRef, useState, use } from "react";
import Link from "next/link";
import { Fragment } from "react";
import { Clock, CheckCircle2, ChefHat, BellRing, Star, ArrowLeft, Download } from "lucide-react";
import DigitalReceipt from "@/components/customer/DigitalReceipt";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { normalizePublicOrder, NormalizedOrder } from "@/lib/order";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import { formatCurrency } from "@/lib/format";

export default function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  const { t } = useLanguage();

  const [order, setOrder] = useState<NormalizedOrder | null>(null);
  const [brandName, setBrandName] = useState<string | null>(null);
  const brandFetchedRef = useRef(false);
  const [rating, setRating] = useState<number>(5);
  const [feedback, setFeedback] = useState("");
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownloadReceipt = async () => {
    if (!order) return;
    setIsDownloading(true);
    try {
      const { toPng } = await import("html-to-image");
      const { default: jsPDF } = await import("jspdf");

      const receiptElement = document.getElementById(`digital-receipt-${order.id}`);
      if (!receiptElement) return;

      const imgData = await toPng(receiptElement, { pixelRatio: 3 });
      
      const width = receiptElement.offsetWidth;
      const height = receiptElement.offsetHeight;

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: [105, (height * 105) / width], // Receipt format width
      });

      pdf.addImage(imgData, "PNG", 0, 0, 105, (height * 105) / width);
      pdf.save(`digital-menu-receipt-${order.orderNumber}.pdf`);
    } catch (err) {
      console.error("Failed to generate PDF", err);
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        const data = await publicApi.getOrderById(orderId);
        if (data) {
          setOrder(normalizePublicOrder(data));
          if (data.branchId && !brandFetchedRef.current) {
            brandFetchedRef.current = true;
            publicApi
              .getRestaurant(data.branchId)
              .then((settings) => {
                if (settings?.name) setBrandName(settings.name.toUpperCase());
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        console.error("Error polling order:", err);
      }
    };

    fetchOrder();
    const interval = setInterval(fetchOrder, 10000); // 10s auto-polling
    return () => clearInterval(interval);
  }, [orderId]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingFeedback(true);
    try {
      await publicApi.submitFeedback(orderId, { rating, comment: feedback });
      setFeedbackSubmitted(true);
    } catch (err) {
      console.error("Feedback error:", err);
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (!order) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <LoadingSpinner size="md" label={t("Loading order details...", "የትዕዛዝ መረጃ በመጫን ላይ...")} />
      </div>
    );
  }

  // Map backend statuses to frontend stepper
  const backendStatusMap: Record<string, number> = {
    DRAFT: 0,
    OPEN: 0,
    SUBMITTED: 1,
    IN_PROGRESS: 1,
    SERVED: 2,
    COMPLETED: 3,
  };
  const statuses = ["Pending", "Preparing", "Ready", "Completed"];
  const currentStep = backendStatusMap[order.status] ?? -1;

  return (
    <div className="min-h-screen bg-surface text-on-surface py-8 px-4 max-w-xl mx-auto font-sans space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-outline hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("Back to Menu", "ወደ ምናሌ ተመለስ")}
        </Link>
        <button
          onClick={handleDownloadReceipt}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 text-xs font-bold text-primary hover:text-primary/80 bg-primary/10 px-3 py-1.5 rounded-full transition-all"
        >
          <Download className="w-4 h-4" />
          {isDownloading ? t("Downloading...", "በማውረድ ላይ...") : t("Download Receipt", "ደረሰኝ አውርድ")}
        </button>
      </div>

      <div className="bg-surface-container-low border border-outline-variant p-6 rounded-3xl space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-outline-variant pb-3">
          <div>
            <span className="text-xs text-outline uppercase tracking-wider font-bold">
              {t("Order Ref", "የትዕዛዝ ቁጥር")}
            </span>
            <h1 className="text-xl font-extrabold text-primary">#{order.orderNumber}</h1>
          </div>
          <div className="text-right">
            <span className="text-xs text-outline">{t("Table", "ጠረጴዛ")}</span>
            <p className="font-bold text-sm">{order.tableNumber}</p>
          </div>
        </div>

        {/* Order Status Progress Stepper */}
        <div className="py-4">
          <div className="flex items-start">
            {statuses.map((st, idx) => {
              const isPassed = idx <= currentStep;
              return (
                <Fragment key={st}>
                  {idx > 0 && (
                    <div className="flex-1 mx-1.5 pt-[17px]">
                      <div
                        className={`h-[3px] rounded-full transition-colors duration-500 ${
                          idx <= currentStep ? "bg-primary" : "bg-surface-container-high"
                        }`}
                      />
                    </div>
                  )}
                  <div className="flex flex-col items-center relative z-10">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                        isPassed
                          ? "bg-primary text-on-primary shadow-md"
                          : "bg-surface-container-high text-outline"
                      }`}
                    >
                      {st === "Pending" && <Clock className="w-4 h-4" />}
                      {st === "Preparing" && <ChefHat className="w-4 h-4" />}
                      {st === "Ready" && <BellRing className="w-4 h-4" />}
                      {st === "Completed" && <CheckCircle2 className="w-4 h-4" />}
                    </div>
                    <span
                      className={`text-[10px] font-semibold mt-1.5 ${
                        isPassed ? "text-primary" : "text-outline"
                      }`}
                    >
                      {st}
                    </span>
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>

        {/* Items Summary */}
        <div className="space-y-2 pt-3 border-t border-outline-variant text-xs">
          {order.items.map((item) => (
          <div key={item.key} className="flex justify-between">
            <span>
              {item.quantity}x {item.name}
            </span>
            <span className="font-bold">
              {formatCurrency(item.total)}
            </span>
          </div>
        ))}

          <div className="pt-3 border-t border-outline-variant space-y-1">
            <div className="flex justify-between text-outline">
              <span>
                {order.taxRate != null && order.taxRate > 0
                  ? t(
                      `VAT (${Math.round(order.taxRate * 100)}%)`,
                      `ታክስ (${Math.round(order.taxRate * 100)}%)`,
                    )
                  : t("VAT", "ታክስ")}
              </span>
              <span>{formatCurrency(order.tax)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-on-surface">
              <span>{t("Total", "ጠቅላላ")}</span>
              <span className="text-primary">{formatCurrency(order.total)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Post-Meal Feedback Rating (Revealed on Completed status) */}
      {(order.status === "Completed" || order.status === "COMPLETED") && (
        <div className="bg-surface-container-low border border-outline-variant p-6 rounded-3xl space-y-4">
          <h2 className="text-base font-bold text-center">
            {t("How was your meal?", "ምግብዎ እንዴት ነበር?")}
          </h2>

          {feedbackSubmitted ? (
            <p className="text-center text-xs font-semibold text-emerald-500 py-4">
              {t("Thank you for your feedback!", "ለሰጡን አስተያየት እናመሰግናለን!")}
            </p>
          ) : (
            <form onSubmit={handleFeedbackSubmit} className="space-y-4">
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        star <= rating
                          ? "fill-amber-400 text-amber-400"
                          : "text-outline-variant"
                      }`}
                    />
                  </button>
                ))}
              </div>

              <textarea
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder={t("Write a comment...", "አስተያየት ይጻፉ...")}
                className="w-full p-3 rounded-xl bg-surface border border-outline-variant text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                rows={3}
              />

              <button
                type="submit"
                disabled={submittingFeedback}
                className="w-full py-3 bg-primary text-on-primary rounded-xl font-bold text-xs hover:opacity-90 transition-all"
              >
                {submittingFeedback ? t("Submitting...", "በመላክ ላይ...") : t("Submit Feedback", "አስተያየት ላክ")}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Hidden Digital Receipt for PDF Generation */}
      <DigitalReceipt order={order} brandName={brandName ?? undefined} />
    </div>
  );
}