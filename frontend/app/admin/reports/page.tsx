"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Banknote,
  Clock,
  Download,
  FileText,
  Package,
  Percent,
  Receipt,
  ShoppingBag,
  Truck,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type ReportExportType } from "@/lib/api/admin";
import { formatCurrency, formatNumber } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  labelOf,
} from "@/lib/labels";

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultRange(): { from: string; to: string } {
  const today = new Date();
  const weekAgo = new Date(today);
  weekAgo.setDate(today.getDate() - 6);
  return { from: toIsoDate(weekAgo), to: toIsoDate(today) };
}

export default function AdminReportsPage() {
  const { selectedBranch } = useBranch();
  const { t } = useLanguage();
  const { toast } = useToast();

  const initial = useMemo(() => defaultRange(), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [exporting, setExporting] = useState<ReportExportType | null>(null);

  const rangeInvalid = Boolean(from && to && from > to);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["adminReports", selectedBranch?.id ?? "all", from, to],
    queryFn: () =>
      adminApi.getReports({
        from: from || undefined,
        to: to || undefined,
      }),
    enabled: !rangeInvalid,
  });

  const handleExport = async (type: ReportExportType) => {
    if (rangeInvalid) return;
    setExporting(type);
    try {
      const blob = await adminApi.downloadReportCsv(type, {
        from: from || undefined,
        to: to || undefined,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `luxury-cafe-${type}-${from || "start"}_${to || "today"}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast({ title: t("Report exported", "ሪፖርት ተልኳል", "Gabaasni ergameera"), type: "success" });
    } catch (err) {
      toast({
        title: t("Could not export report", "ሪፖርቱን መላክ አልተቻለም", "Gabaasa erguu hin dandeenye"),
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setExporting(null);
    }
  };

  const summary = data?.summary;
  const maxDayRevenue = Math.max(
    1,
    ...(data?.byDay ?? []).map((day) => day.revenue),
  );

  const summaryCards = summary
    ? [
        {
          label: t("Revenue", "ገቢ", "Galii"),
          value: formatCurrency(summary.revenue),
          icon: <Banknote className="w-5 h-5" />,
          hint: t("Paid orders in range", "በክልሉ የተከፈሉ ትዕዛዞች", "Ajajawwan kaffalaman gosa kana keessatti"),
        },
        {
          label: t("Orders", "ትዕዛዞች", "Ajajawwan"),
          value: formatNumber(summary.orderCount, 0),
          icon: <ShoppingBag className="w-5 h-5" />,
          hint: t("Paid orders in range", "በክልሉ የተከፈሉ ትዕዛዞች", "Ajajawwan kaffalaman gosa kana keessatti"),
        },
        {
          label: t("Average Order", "አማካይ ትዕዛዝ", "Ajaja Giddugaleessaa"),
          value: formatCurrency(summary.avgOrder),
          icon: <Receipt className="w-5 h-5" />,
          hint: t("Revenue ÷ orders", "ገቢ ÷ ትዕዛዞች", "Galii ÷ ajajawwan"),
        },
        {
          label: t("VAT (included)", "ቫት (ተካቷል)", "VAT (dabalameera)"),
          value: formatCurrency(summary.vat),
          icon: <Percent className="w-5 h-5" />,
          hint: t("Included in revenue", "በገቢው ውስጥ ተካቷል", "Galii keessatti dabalameera"),
        },
        {
          label: t("Delivery Fees", "የማድረሻ ክፍያዎች", "Kaffaltiiwwan Geessuu"),
          value: formatCurrency(summary.deliveryFees),
          icon: <Truck className="w-5 h-5" />,
          hint: t("Collected delivery fees", "የተሰበሰቡ የማድረሻ ክፍያዎች", "Kaffaltiiwwan geessuu sassaabaman"),
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          {t("Reports", "ሪፖርቶች", "Gabaasawwan")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {t("Paid-order revenue, VAT and item performance for a date range.", "ለተወሰነ የቀን ክልል የተከፈለ ገቢ፣ ቫት እና የእቃ አፈጻጸም።", "Gosa guyyaa kanaaf galii ajaja kaffalamee, VAT fi raawwii meeshaalee.")}
        </p>
      </div>

      {/* Date range + exports */}
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="report-from"
              className="block text-[11px] font-semibold text-on-surface-muted mb-1"
            >
              {t("From", "ከ", "Irraa")}
            </label>
            <input
              id="report-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="report-to"
              className="block text-[11px] font-semibold text-on-surface-muted mb-1"
            >
              {t("To", "እስከ", "Hanga")}
            </label>
            <input
              id="report-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              loading={exporting === "orders"}
              disabled={rangeInvalid || Boolean(exporting)}
              onClick={() => handleExport("orders")}
            >
              {t("Orders CSV", "የትዕዛዞች CSV", "CSV Ajajawwan")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              loading={exporting === "items"}
              disabled={rangeInvalid || Boolean(exporting)}
              onClick={() => handleExport("items")}
            >
              {t("Items CSV", "የእቃዎች CSV", "CSV Meeshaalee")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              loading={exporting === "days"}
              disabled={rangeInvalid || Boolean(exporting)}
              onClick={() => handleExport("days")}
            >
              {t("Days CSV", "የቀኖች CSV", "CSV Guyyaa")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              loading={exporting === "payments"}
              disabled={rangeInvalid || Boolean(exporting)}
              onClick={() => handleExport("payments")}
            >
              {t("Payments CSV", "የክፍያዎች CSV", "CSV Kaffaltiiwwan")}
            </Button>
          </div>
        </div>

        {rangeInvalid && (
          <p className="text-[11px] font-semibold text-rose-600">
            {t("The start date must be on or before the end date.", "የመጀመሪያው ቀን በመጨረሻው ቀን ላይ ወይም ከዚያ በፊት መሆን አለበት።", "Guyyaan jalqabaa guyyaa xumuraa irratti ykn dura ta'uu qaba.")}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-faint font-medium">
          <Clock className="w-3.5 h-3.5" />
          {isFetching && !isLoading
            ? t("Refreshing…", "በማደስ ላይ…", "Haaromsaa jira…")
            : t("Totals include paid orders only.", "ድምሩ የተከፈሉ ትዕዛዞችን ብቻ ያካትታል።", "Waliigalli ajajawwan kaffalaman qofa dabalata.")}
        </div>
      </div>

      {isLoading && !rangeInvalid && (
        <div className="flex items-center justify-center py-24">
          <LoadingSpinner size="lg" label={t("Loading reports…", "ሪፖርቶችን በመጫን ላይ…", "Gabaasawwan fe'aa jira…")} />
        </div>
      )}

      {isError && !isLoading && !rangeInvalid && (
        <ErrorState
          title={t("Failed to load reports", "ሪፖርቶችን መጫን አልተሳካም", "Gabaasawwan fe'uu hin milkoofne")}
          description={t("Please try again in a moment.", "እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።", "Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.")}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && data && !rangeInvalid && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {summaryCards.map((card) => (
              <div
                key={card.label}
                className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-on-surface-muted">
                    {card.label}
                  </p>
                  <span className="w-8 h-8 rounded-xl bg-primary-container/60 text-primary flex items-center justify-center">
                    {card.icon}
                  </span>
                </div>
                <p className="text-2xl font-black text-on-surface mt-3 tracking-tight tabular-nums">
                  {card.value}
                </p>
                <p className="text-[11px] text-on-surface-faint font-medium mt-1">
                  {card.hint}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue by day */}
            <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/40">
                <h2 className="text-sm font-bold text-on-surface">
                  {t("By Day", "በቀን", "Guyyaan")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Daily paid revenue", "የቀን የተከፈለ ገቢ", "Galii guyyaa kaffalame")}
                </p>
              </div>

              {data.byDay.length === 0 ? (
                <EmptyState
                  icon={<FileText className="w-7 h-7" />}
                  title={t("No sales in this range", "በዚህ ክልል ሽያጭ የለም", "Gosa kana keessatti gurgurtaan hin jiru")}
                  description={t("Try a wider date range.", "ሰፋ ያለ የቀን ክልል ይሞክሩ።", "Gosa guyyaa bal'aa yaali.")}
                  className="py-10"
                />
              ) : (
                <div className="p-5 space-y-3">
                  {data.byDay.map((day) => (
                    <div key={day.date} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface">
                          {day.date}
                        </span>
                        <span className="text-on-surface-muted tabular-nums">
                          {day.orders}{" "}
                          {t(
                            day.orders === 1 ? "order" : "orders",
                            day.orders === 1 ? "ትዕዛዝ" : "ትዕዛዞች",
                            day.orders === 1 ? "ajaja" : "ajajawwan",
                          )}{" "}
                          ·{" "}
                          <span className="font-bold text-on-surface">
                            {formatCurrency(day.revenue)}
                          </span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{
                            width: `${Math.max(
                              2,
                              Math.round((day.revenue / maxDayRevenue) * 100),
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* By order type */}
            <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-outline-variant/40">
                <h2 className="text-sm font-bold text-on-surface">
                  {t("By Order Type", "በትዕዛዝ ዓይነት", "Gosa Ajajaan")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Revenue per service type", "በአገልግሎት ዓይነት ገቢ", "Galii gosa tajaajilaatiin")}
                </p>
              </div>

              {data.byType.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag className="w-7 h-7" />}
                  title={t("No orders in this range", "በዚህ ክልል ትዕዛዝ የለም", "Gosa kana keessatti ajajni hin jiru")}
                  description={t("Paid orders will be summarised here.", "የተከፈሉ ትዕዛዞች እዚህ ይጠቃለላሉ።", "Ajajawwan kaffalaman asitti ni cuunfamu.")}
                  className="py-10"
                />
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-on-surface-faint">
                      <th className="px-5 py-2.5 font-bold">{t("Type", "አይነት", "Gosa")}</th>
                      <th className="px-5 py-2.5 font-bold text-right">
                        {t("Orders", "ትዕዛዞች", "Ajajawwan")}
                      </th>
                      <th className="px-5 py-2.5 font-bold text-right">
                        {t("Revenue", "ገቢ", "Galii")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {data.byType.map((row) => (
                      <tr key={row.type}>
                        <td className="px-5 py-2.5 font-semibold text-on-surface">
                          {t(...labelOf(ORDER_TYPE_LABELS, row.type))}
                        </td>
                        <td className="px-5 py-2.5 text-right text-on-surface-muted tabular-nums">
                          {row.orders}
                        </td>
                        <td className="px-5 py-2.5 text-right font-bold text-on-surface tabular-nums">
                          {formatCurrency(row.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          {/* By payment method */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
              <Banknote className="w-4 h-4 text-on-surface-faint" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("By Payment Method", "በክፍያ ዘዴ", "Mala Kaffaltiitiin")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Revenue per payment method", "በክፍያ ዘዴ ገቢ", "Galii mala kaffaltiitiin")}
                </p>
              </div>
            </div>

            {!data.byPaymentMethod || data.byPaymentMethod.length === 0 ? (
              <EmptyState
                icon={<Banknote className="w-7 h-7" />}
                title={t("No payments in this range", "በዚህ ክልል ክፍያ የለም", "Gosa kana keessatti kaffaltiin hin jiru")}
                description={t("Paid orders will be summarised by method here.", "የተከፈሉ ትዕዛዞች በእዚህ በዘዴ ይጠቃለላሉ።", "Ajajawwan kaffalaman asitti malaan ni cuunfamu.")}
                className="py-10"
              />
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-on-surface-faint">
                    <th className="px-5 py-2.5 font-bold">{t("Method", "ዘዴ", "Mala")}</th>
                    <th className="px-5 py-2.5 font-bold text-right">
                      {t("Orders", "ትዕዛዞች", "Ajajawwan")}
                    </th>
                    <th className="px-5 py-2.5 font-bold text-right">
                      {t("Revenue", "ገቢ", "Galii")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {data.byPaymentMethod.map((row) => (
                    <tr key={row.method}>
                      <td className="px-5 py-2.5 font-semibold text-on-surface">
                        {t(...labelOf(PAYMENT_METHOD_LABELS, row.method))}
                      </td>
                      <td className="px-5 py-2.5 text-right text-on-surface-muted tabular-nums">
                        {row.orders}
                      </td>
                      <td className="px-5 py-2.5 text-right font-bold text-on-surface tabular-nums">
                        {formatCurrency(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Top items */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
              <Package className="w-4 h-4 text-on-surface-faint" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("Top Items", "ከፍተኛ እቃዎች", "Meeshaalee Olii")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t("Best sellers by quantity in this range", "በዚህ ክልል በብዛት የተሸጡ", "Turuu baay'inaan gosa kana keessatti")}
                </p>
              </div>
            </div>

            {data.topItems.length === 0 ? (
              <EmptyState
                icon={<Package className="w-7 h-7" />}
                title={t("No items sold in this range", "በዚህ ክልል የተሸጠ እቃ የለም", "Gosa kana keessatti meeshaan gurgurame hin jiru")}
                description={t("Paid orders will rank your dishes here.", "የተከፈሉ ትዕዛዞች ምግቦችዎን እዚህ ደረጃ ይሰጣሉ።", "Ajajawwan kaffalaman nyaatota kee asitti sadarkaa kenna.")}
                className="py-10"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {data.topItems.map((item, index) => (
                  <div
                    key={item.name}
                    className="flex items-center gap-3 px-5 py-3 text-xs"
                  >
                    <span className="w-5 text-sm font-black text-on-surface-faint">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-on-surface truncate">
                        {item.name}
                      </span>
                      <span className="block text-[11px] text-on-surface-faint">
                        <span className="tabular-nums">{item.quantity}</span>{" "}
                        {t("sold", "ተሸጠ", "gurgurame")}
                      </span>
                    </span>
                    <span className="font-bold text-on-surface shrink-0 tabular-nums">
                      {formatCurrency(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
