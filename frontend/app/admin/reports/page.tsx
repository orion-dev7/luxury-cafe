"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Banknote,
  ChevronDown,
  Clock,
  Download,
  FileText,
  Minus,
  Package,
  Percent,
  Receipt,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Truck,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type ReportExportType } from "@/lib/api/admin";
import { formatCurrency, formatNumber } from "@/lib/format";
import {
  FIXED_REPORT_PRESETS,
  formatReportHour,
  reportPresetRange,
  reportSummaryDeltas,
  resolveReportRange,
  type FixedReportPreset,
  type ReportMetricDelta,
  type ReportPreset,
  type ReportSummaryDeltas,
} from "@/lib/adminReports";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Button from "@/components/shared/Button";
import SegmentedControl from "@/components/shared/SegmentedControl";
import { Skeleton, SkeletonKpiRow, SkeletonTable } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  labelOf,
} from "@/lib/labels";

type SummaryMetricKey = keyof ReportSummaryDeltas;

const PRESET_LABELS: Record<ReportPreset, [string, string, string]> = {
  today: ["Today", "ዛሬ", "Har'a"],
  yesterday: ["Yesterday", "ትናንት", "Kaleessa"],
  last7: ["Last 7 days", "ያለፉት 7 ቀናት", "Guyyoota 7 darban"],
  thisMonth: ["This month", "በዚህ ወር", "Ji'a kana"],
  custom: ["Custom", "ብጁ", "Madda"],
};

const DAY_PREVIEW_LIMIT = 14;

const EXPORT_OPTIONS: Array<{
  type: ReportExportType;
  label: [string, string, string];
}> = [
  { type: "orders", label: ["Orders CSV", "የትዕዛዞች CSV", "CSV Ajajawwan"] },
  { type: "items", label: ["Items CSV", "የእቃዎች CSV", "CSV Meeshaalee"] },
  { type: "days", label: ["Days CSV", "የቀኖች CSV", "CSV Guyyaa"] },
  { type: "hours", label: ["Hours CSV", "የሰዓቶች CSV", "CSV Sa'aatii"] },
  {
    type: "payments",
    label: ["Payments CSV", "የክፍያዎች CSV", "CSV Kaffaltiiwwan"],
  },
];

function formatDeltaPercent(percent: number | null): string {
  if (percent === null) return "";
  const rounded = Math.round(percent * 10) / 10;
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${formatNumber(rounded, 1)}%`;
}

export default function AdminReportsPage() {
  const { selectedBranch } = useBranch();
  const { t } = useLanguage();
  const { toast } = useToast();

  const initialRange = useMemo(() => reportPresetRange("last7"), []);
  const [preset, setPreset] = useState<ReportPreset>("last7");
  const [customFrom, setCustomFrom] = useState(initialRange.from);
  const [customTo, setCustomTo] = useState(initialRange.to);
  const [compare, setCompare] = useState(true);
  const [exporting, setExporting] = useState<ReportExportType | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [showAllDays, setShowAllDays] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);

  const resolved = resolveReportRange({
    preset,
    from: customFrom,
    to: customTo,
  });
  const rangeInvalid = !resolved.valid;
  const from = resolved.from;
  const to = resolved.to;

  const presetOptions: Array<{ value: ReportPreset; label: string }> = [
    ...FIXED_REPORT_PRESETS.map((value) => ({
      value: value as ReportPreset,
      label: t(...PRESET_LABELS[value]),
    })),
    { value: "custom", label: t(...PRESET_LABELS.custom) },
  ];

  const handlePresetChange = (next: ReportPreset) => {
    if (next === "custom") {
      const fixed = preset as FixedReportPreset;
      const base =
        preset === "custom" ? { from: customFrom, to: customTo } : reportPresetRange(fixed);
      if (!customFrom || !customTo) {
        setCustomFrom(base.from);
        setCustomTo(base.to);
      }
    }
    setPreset(next);
  };

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [
      "adminReports",
      selectedBranch?.id ?? "all",
      from,
      to,
      compare,
    ],
    queryFn: () =>
      adminApi.getReports({
        from: from || undefined,
        to: to || undefined,
        compare,
      }),
    enabled: !rangeInvalid,
    placeholderData: keepPreviousData,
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
      toast({
        title: t("Report exported", "ሪፖርት ተልኳል", "Gabaasni ergameera"),
        type: "success",
      });
    } catch (err) {
      console.error("Failed to export report", err);
      toast({
        title: t(
          "Could not export report",
          "ሪፖርቱን መላክ አልተቻለም",
          "Gabaasa erguu hin dandeenye",
        ),
        description: t(
          "Please check your connection and try again.",
          "እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
          "Maaloo wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
        ),
        type: "error",
      });
    } finally {
      setExporting(null);
    }
  };

  const summary = data?.summary;
  const previousSummary = data?.compare?.summary;
  const deltas =
    summary && previousSummary
      ? reportSummaryDeltas(summary, previousSummary)
      : null;

  const allDays = data?.byDay ?? [];
  const visibleDays = showAllDays
    ? allDays
    : allDays.slice(-DAY_PREVIEW_LIMIT);
  const maxDayRevenue = Math.max(1, ...allDays.map((day) => day.revenue));
  const allHours = data?.byHour ?? [];
  const maxHourRevenue = Math.max(1, ...allHours.map((hour) => hour.revenue));

  const summaryCards: Array<{
    key: SummaryMetricKey;
    label: string;
    value: string;
    icon: ReactNode;
    hint: string;
  }> = summary
    ? [
        {
          key: "revenue",
          label: t("Revenue", "ገቢ", "Galii"),
          value: formatCurrency(summary.revenue),
          icon: <Banknote className="w-5 h-5" aria-hidden="true" />,
          hint: t(
            "Paid orders in range",
            "በክልሉ የተከፈሉ ትዕዛዞች",
            "Ajajawwan kaffalaman gosa kana keessatti",
          ),
        },
        {
          key: "orderCount",
          label: t("Orders", "ትዕዛዞች", "Ajajawwan"),
          value: formatNumber(summary.orderCount, 0),
          icon: <ShoppingBag className="w-5 h-5" aria-hidden="true" />,
          hint: t(
            "Paid orders in range",
            "በክልሉ የተከፈሉ ትዕዛዞች",
            "Ajajawwan kaffalaman gosa kana keessatti",
          ),
        },
        {
          key: "avgOrder",
          label: t("Average Order", "አማካይ ትዕዛዝ", "Ajaja Giddugaleessaa"),
          value: formatCurrency(summary.avgOrder),
          icon: <Receipt className="w-5 h-5" aria-hidden="true" />,
          hint: t("Revenue ÷ orders", "ገቢ ÷ ትዕዛዞች", "Galii ÷ ajajawwan"),
        },
        {
          key: "vat",
          label: t("VAT (included)", "ቫት (ተካቷል)", "VAT (dabalameera)"),
          value: formatCurrency(summary.vat),
          icon: <Percent className="w-5 h-5" aria-hidden="true" />,
          hint: t(
            "Included in revenue",
            "በገቢው ውስጥ ተካቷል",
            "Galii keessatti dabalameera",
          ),
        },
        {
          key: "deliveryFees",
          label: t("Delivery Fees", "የማድረሻ ክፍያዎች", "Kaffaltiiwwan Geessuu"),
          value: formatCurrency(summary.deliveryFees),
          icon: <Truck className="w-5 h-5" aria-hidden="true" />,
          hint: t(
            "Collected delivery fees",
            "የተሰበሰቡ የማድረሻ ክፍያዎች",
            "Kaffaltiiwwan geessuu sassaabaman",
          ),
        },
      ]
    : [];

  const renderDelta = (delta: ReportMetricDelta | undefined) => {
    if (!delta || !previousSummary) return null;
    const percent = delta.percent;
    const positive = percent !== null && percent > 0;
    const negative = percent !== null && percent < 0;
    const tone = positive
      ? "bg-success-container text-on-success-container"
      : negative
        ? "bg-danger-container text-on-danger-container"
        : "bg-surface-container-high text-on-surface-muted";
    const Icon = positive ? TrendingUp : negative ? TrendingDown : Minus;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold tabular-nums ${tone}`}
        >
          <Icon className="h-3 w-3" aria-hidden="true" />
          {percent === null
            ? t("New", "አዲስ", "Haaraa")
            : formatDeltaPercent(percent)}
        </span>
        <span className="text-on-surface-faint font-medium">
          {t("vs", "ከ", "wakka")} {formatCurrency(delta.previous)}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          {t("Reports", "ሪፖርቶች", "Gabaasawwan")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {t(
            "Paid-order revenue, VAT and item performance for a date range.",
            "ለተወሰነ የቀን ክልል የተከፈለ ገቢ፣ ቫት እና የእቃ አፈጻጸም።",
            "Gosa guyyaa kanaaf galii ajaja kaffalamee, VAT fi raawwii meeshaalee.",
          )}
        </p>
      </div>

      {/* Date range + exports */}
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl
            options={presetOptions}
            value={preset}
            onChange={handlePresetChange}
            ariaLabel={t("Report date range", "የሪፖርት ቀን ክልል", "Gosa guyyaa gabaasaa")}
            size="sm"
          />
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
              className="rounded border-outline-variant accent-primary"
            />
            {t(
              "Compare to previous period",
              "ከቀዳሚው ወቅት ጋር አወዳድር",
              "Yeroo darbe waliin madaali",
            )}
          </label>
        </div>

        {preset === "custom" && (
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
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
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
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-faint font-medium">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            {!rangeInvalid && (
              <span className="tabular-nums font-semibold text-on-surface-muted">
                {from} – {to}
              </span>
            )}
            {isFetching && !isLoading ? (
              <span>
                {t("Refreshing…", "በማደስ ላይ…", "Haaromsaa jira…")}
              </span>
            ) : (
              <span>
                {t(
                  "Totals include paid orders only (Addis Ababa days).",
                  "ድምሩ የተከፈሉ ትዕዛዞችን ብቻ ያካትታል (የአዲስ አበባ ቀናት)።",
                  "Waliigalli ajajawwan kaffalaman qofa dabalata (guyyoota Finfinnee).",
                )}
              </span>
            )}
          </div>

          <div ref={exportMenuRef} className="relative">
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11"
              icon={<Download className="w-3.5 h-3.5" />}
              disabled={rangeInvalid || Boolean(exporting)}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              onClick={() => setExportMenuOpen((value) => !value)}
            >
              {exporting
                ? t("Exporting…", "በመላክ ላይ…", "Ergaa jira…")
                : t("Export CSV", "CSV ላክ", "CSV Ergi")}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  exportMenuOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </Button>
            {exportMenuOpen && (
              <div
                role="menu"
                aria-label={t("Export report", "ሪፖርት ላክ", "Gabaasa ergi")}
                className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-1 shadow-lg"
              >
                {EXPORT_OPTIONS.map((option) => (
                  <button
                    key={option.type}
                    type="button"
                    role="menuitem"
                    disabled={Boolean(exporting)}
                    onClick={() => {
                      setExportMenuOpen(false);
                      void handleExport(option.type);
                    }}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-50"
                  >
                    <span>{t(...option.label)}</span>
                    {exporting === option.type ? (
                      <span
                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
                        aria-hidden="true"
                      />
                    ) : (
                      <Download
                        className="h-3.5 w-3.5 text-on-surface-faint"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {rangeInvalid && (
          <p className="text-[11px] font-semibold text-danger">
            {t(
              "Choose a valid start and end date, with the start on or before the end.",
              "ትክክለኛ የመጀመሪያ እና የመጨረሻ ቀን ይምረጡ፤ መጀመሪያው ቀን ከመጨረሻው በፊት ወይም በእሱ ላይ መሆን አለበት።",
              "Guyyaa jalqabaa fi xumuraa sirrii filadhu; jalqabaan xumuraa dura ykn isa irra ta'uu qaba.",
            )}
          </p>
        )}
      </div>

      {isLoading && !rangeInvalid && (
        <div className="space-y-6" aria-busy="true">
          <SkeletonKpiRow count={5} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 space-y-3">
              <Skeleton radius="sm" height={14} width="30%" />
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} radius="sm" height={22} />
              ))}
            </div>
            <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5">
              <SkeletonTable rows={5} columns={3} />
            </div>
          </div>
        </div>
      )}

      {isError && !isLoading && !rangeInvalid && (
        <ErrorState
          title={t(
            "Failed to load reports",
            "ሪፖርቶችን መጫን አልተሳካም",
            "Gabaasawwan fe'uu hin milkoofne",
          )}
          description={t(
            "Please try again in a moment.",
            "እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።",
            "Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.",
          )}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && data && !rangeInvalid && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
            {summaryCards.map((card) => (
              <div
                key={card.key}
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
                {compare && deltas ? renderDelta(deltas[card.key]) : null}
              </div>
            ))}
          </div>

          {compare && previousSummary && (
            <p className="text-[11px] text-on-surface-faint font-medium">
              {t(
                "Compared with",
                "የተነጻጸረው ከ",
                "Waliin madaalame",
              )}{" "}
              <span className="tabular-nums text-on-surface-muted font-semibold">
                {previousSummary.from} – {previousSummary.to}
              </span>
            </p>
          )}

          {data.refunds && (
            <p className="text-[11px] text-on-surface-faint font-medium">
              <span className="font-semibold text-on-surface-muted">
                {t("Refunds in range", "በክልሉ ተመላሽ ክፍያዎች", "Deebiiwwan kaffaltii gosa kana keessatti")}
              </span>
              : <span className="tabular-nums">{formatNumber(data.refunds.count, 0)}</span>
              {" · "}
              <span className="tabular-nums">{formatCurrency(data.refunds.amount)}</span>
              {" · "}
              {t(
                "excluded from paid revenue",
                "ከተከፈለ ገቢ ውጪ",
                "galii kaffalame keessaa baheera",
              )}
            </p>
          )}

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
                  title={t(
                    "No sales in this range",
                    "በዚህ ክልል ሽያጭ የለም",
                    "Gosa kana keessatti gurgurtaan hin jiru",
                  )}
                  description={t(
                    "Try a wider date range.",
                    "ሰፋ ያለ የቀን ክልል ይሞክሩ።",
                    "Gosa guyyaa bal'aa yaali.",
                  )}
                  className="py-10"
                />
              ) : (
                <div className="p-5 space-y-3">
                  {visibleDays.map((day) => (
                    <div key={day.date} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-on-surface tabular-nums">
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
                  {allDays.length > DAY_PREVIEW_LIMIT && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/40 pt-3">
                      <p className="text-[11px] font-medium text-on-surface-faint">
                        {showAllDays
                          ? t(
                              `Showing all ${allDays.length} days`,
                              `ሁሉም ${allDays.length} ቀናት ታይተዋል`,
                              `Guyyoota ${allDays.length} hundi mul'atan`,
                            )
                          : t(
                              `Showing latest ${DAY_PREVIEW_LIMIT} of ${allDays.length} days`,
                              `የመጨረሻዎቹ ${DAY_PREVIEW_LIMIT} ከ${allDays.length} ቀናት ታይተዋል`,
                              `Guyyoota ${DAY_PREVIEW_LIMIT} dhiyoo ${allDays.length} keessaa mul'atan`,
                            )}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAllDays((value) => !value)}
                        className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-semibold text-primary hover:underline"
                      >
                        {showAllDays
                          ? t("Show less", "ያነሰ አሳይ", "Xiqqaa agarsiisi")
                          : t("Show all", "ሁሉንም አሳይ", "Hunda agarsiisi")}
                      </button>
                    </div>
                  )}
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
                  {t(
                    "Revenue per service type",
                    "በአገልግሎት ዓይነት ገቢ",
                    "Galii gosa tajaajilaatiin",
                  )}
                </p>
              </div>

              {data.byType.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag className="w-7 h-7" />}
                  title={t(
                    "No orders in this range",
                    "በዚህ ክልል ትዕዛዝ የለም",
                    "Gosa kana keessatti ajajni hin jiru",
                  )}
                  description={t(
                    "Paid orders will be summarised here.",
                    "የተከፈሉ ትዕዛዞች እዚህ ይጠቃለላሉ።",
                    "Ajajawwan kaffalaman asitti ni cuunfamu.",
                  )}
                  className="py-10"
                />
              ) : (
                <div className="overflow-x-auto">
                <table className="w-full min-w-[360px] text-xs">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-on-surface-faint">
                      <th className="px-5 py-2.5 font-bold">
                        {t("Type", "አይነት", "Gosa")}
                      </th>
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
                </div>
              )}
            </section>
          </div>

          {/* Peak hours */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
              <Clock className="w-4 h-4 text-on-surface-faint" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("Peak Hours", "ከፍተኛ ሰዓቶች", "Sa'aatii Baay'ee")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t(
                    "Paid orders and revenue by hour (Addis Ababa time)",
                    "በሰዓት የተከፈሉ ትዕዛዞችና ገቢ (የአዲስ አበባ ሰዓት)",
                    "Ajajawwan kaffalaman fi galii sa'aatiidhaan (yeroo Finfinnee)",
                  )}
                </p>
              </div>
            </div>

            {allHours.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-7 h-7" />}
                title={t(
                  "No sales in this range",
                  "በዚህ ክልል ሽያጭ የለም",
                  "Gosa kana keessatti gurgurtaan hin jiru",
                )}
                description={t(
                  "Try a wider date range.",
                  "ሰፋ ያለ የቀን ክልል ይሞክሩ።",
                  "Gosa guyyaa bal'aa yaali.",
                )}
                className="py-10"
              />
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-3 p-5 sm:grid-cols-2">
                {allHours.map((row) => (
                  <div key={row.hour} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-on-surface tabular-nums">
                        {formatReportHour(row.hour)}
                      </span>
                      <span className="text-on-surface-muted tabular-nums">
                        {row.orders}{" "}
                        {t(
                          row.orders === 1 ? "order" : "orders",
                          row.orders === 1 ? "ትዕዛዝ" : "ትዕዛዞች",
                          row.orders === 1 ? "ajaja" : "ajajawwan",
                        )}{" "}
                        ·{" "}
                        <span className="font-bold text-on-surface">
                          {formatCurrency(row.revenue)}
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{
                          width: `${Math.max(
                            2,
                            Math.round((row.revenue / maxHourRevenue) * 100),
                          )}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* By payment method */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
              <Banknote className="w-4 h-4 text-on-surface-faint" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("By Payment Method", "በክፍያ ዘዴ", "Mala Kaffaltiitiin")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t(
                    "Revenue per payment method",
                    "በክፍያ ዘዴ ገቢ",
                    "Galii mala kaffaltiitiin",
                  )}
                </p>
              </div>
            </div>

            {!data.byPaymentMethod || data.byPaymentMethod.length === 0 ? (
              <EmptyState
                icon={<Banknote className="w-7 h-7" />}
                title={t(
                  "No payments in this range",
                  "በዚህ ክልል ክፍያ የለም",
                  "Gosa kana keessatti kaffaltiin hin jiru",
                )}
                description={t(
                  "Paid orders will be summarised by method here.",
                  "የተከፈሉ ትዕዛዞች በእዚህ በዘዴ ይጠቃለላሉ።",
                  "Ajajawwan kaffalaman asitti malaan ni cuunfamu.",
                )}
                className="py-10"
              />
            ) : (
              <div className="overflow-x-auto">
              <table className="w-full min-w-[360px] text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-on-surface-faint">
                    <th className="px-5 py-2.5 font-bold">
                      {t("Method", "ዘዴ", "Mala")}
                    </th>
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
              </div>
            )}
          </section>

          {/* Top items */}
          <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
              <Package className="w-4 h-4 text-on-surface-faint" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("Top Items", "ከፍተኛ እቃዎች", "Meeshaalee Olii")}
                </h2>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t(
                    "Best sellers by quantity in this range",
                    "በዚህ ክልል በብዛት የተሸጡ",
                    "Turuu baay'inaan gosa kana keessatti",
                  )}
                </p>
              </div>
            </div>

            {data.topItems.length === 0 ? (
              <EmptyState
                icon={<Package className="w-7 h-7" />}
                title={t(
                  "No items sold in this range",
                  "በዚህ ክልል የተሸጠ እቃ የለም",
                  "Gosa kana keessatti meeshaan gurgurame hin jiru",
                )}
                description={t(
                  "Paid orders will rank your dishes here.",
                  "የተከፈሉ ትዕዛዞች ምግቦችዎን እዚህ ደረጃ ይሰጣሉ።",
                  "Ajajawwan kaffalaman nyaatota kee asitti sadarkaa kenna.",
                )}
                className="py-10"
              />
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {data.topItems.map((item, index) => (
                  <div
                    key={item.name}
                    className="flex items-center gap-3 px-5 py-3 text-xs"
                  >
                    <span className="w-5 text-sm font-black text-on-surface-faint tabular-nums">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-on-surface truncate">
                        {t(item.name, item.nameAm, item.nameOm)}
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
