"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Info,
  RefreshCw,
  RotateCcw,
  Utensils,
} from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import type { Food, PublicOrder } from "@/types";
import { formatCurrency } from "@/lib/format";
import { buildSelectedOptions, computeUnitPrice } from "@/lib/cart";
import { planReorder, type ReorderWarning } from "@/lib/tracking";
import Button from "@/components/shared/Button";
import EmptyState from "@/components/shared/EmptyState";
import Sheet from "@/components/shared/Sheet";
import { Skeleton } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";

interface ReorderSheetProps {
  isOpen: boolean;
  onClose: () => void;
  order: PublicOrder;
  menuHref: string;
}

function WarningsList({ warnings }: { warnings: ReorderWarning[] }) {
  const { t } = useLanguage();
  if (warnings.length === 0) return null;

  return (
    <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-container/60 p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-warning-container">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        {t("A few changes", "ጥቂት ለውጦች", "Jijjiirama muraasa")}
      </p>
      <ul className="space-y-1.5">
        {warnings.map((warning, index) => {
          const name = t(
            warning.name,
            warning.nameAm ?? warning.name,
            warning.nameOm ?? warning.name,
          );
          return (
            <li
              key={`${warning.kind}-${warning.name}-${index}`}
              className="flex items-start gap-2 text-[11px] leading-relaxed text-on-surface-muted"
            >
              {warning.kind === "price_changed" ? (
                <Info
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info"
                  aria-hidden="true"
                />
              ) : (
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
              )}
              <span>
                <span className="font-semibold text-on-surface">{name}</span>
                {" — "}
                {warning.kind === "skipped_unavailable" &&
                  t(
                    "sold out or unavailable, so it will be skipped.",
                    "አልቀረም ወይም አይገኝም፣ ስለዚህ ይዘለላል።",
                    "hin jiru ykn hin argamu, kanaaf ni darbama.",
                  )}
                {warning.kind === "skipped_options" &&
                  t(
                    "required options are no longer available, so it will be skipped.",
                    "አስፈላጊ አማራጮቹ ከእንግዲህ አይገኙም፣ ስለዚህ ይዘለላል።",
                    "filannoonni barbaachisan hin argaman, kanaaf ni darbama.",
                  )}
                {warning.kind === "options_changed" &&
                  t(
                    "some options are no longer available, so the remaining valid options were kept.",
                    "አንዳንድ አማራጮች ከእንግዲህ አይገኙም፣ ስለዚህ ቀሪዎቹ ትክክለኛ አማራጮች ተጠብቀዋል።",
                    "filannoonni tokko tokko hin argaman, kanaaf filannoonni sirrii hafan eegaman.",
                  )}
                {warning.kind === "price_changed" && (
                  <>
                    {t("price changed from", "ዋጋው ተቀይሯል ከ", "gatiin jijjiirameera irraa")}{" "}
                    <span className="tabular-nums line-through">
                      {formatCurrency(warning.previousUnitPrice)}
                    </span>{" "}
                    {t("to", "ወደ", "gara")}{" "}
                    <span className="font-bold tabular-nums text-on-surface">
                      {formatCurrency(warning.currentUnitPrice)}
                    </span>
                    .
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ReorderSheet({
  isOpen,
  onClose,
  order,
  menuHref,
}: ReorderSheetProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const { toast } = useToast();
  const { setBranchId, replaceCart } = useCart();

  const foodsQuery = useQuery({
    queryKey: ["reorderFoods", order.branch.id],
    queryFn: () => publicApi.getFoods({ branchId: order.branch.id }),
    enabled: isOpen,
    staleTime: 30_000,
  });

  const plan = useMemo(
    () => (foodsQuery.data ? planReorder(order, foodsQuery.data) : null),
    [order, foodsQuery.data],
  );

  const handleBrowse = () => {
    onClose();
    router.push(menuHref);
  };

  const handleRechoose = (food: Food) => {
    setBranchId(order.branch.id);
    onClose();
    router.push(
      `/food/${food.id}?branchId=${encodeURIComponent(order.branch.id)}`,
    );
  };

  const handleConfirm = () => {
    if (!plan || plan.lines.length === 0) return;
    setBranchId(order.branch.id);
    replaceCart(
      plan.lines.map((line) => ({
        food: line.food,
        quantity: line.quantity,
        selectedOptionIds: line.selectedOptionIds,
        notes: line.notes,
      })),
    );
    toast({
      type: "success",
      title: t(
        "Items added to your cart",
        "እቃዎቹ ወደ ቅርጫትዎ ተጨምረዋል",
        "Meeshaaleen gara gaarii keetti dabalatan",
      ),
      description: t(
        "Review your cart and checkout when you're ready.",
        "ቅርጫትዎን ይመልከቱና ዝግጁ ሲሆኑ ወደ ክፍያ ይቀጥሉ።",
        "Gaarii kee ilaaliitii yeroo qophaattu gara kaffaltiitti itti fufi.",
      ),
    });
    onClose();
    router.push(menuHref);
  };

  const hasLines = Boolean(plan && plan.lines.length > 0);

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={t("Order again", "እንደገና አዝዝ", "Irra Deebi'ii Ajaji")}
      description={t(
        "We'll rebuild your cart from this order using the current menu.",
        "ቅርጫትዎን ከዚህ ትዕዛዝ በአሁኑ ምናሌ መሠረት እንደገና እንሠራለን።",
        "Gaarii kee ajaja kana irraa menyuu ammaa fayyadamuun irra deebi'inee ijaarra.",
      )}
      widthClass="sm:w-[430px] lg:w-[460px]"
      closeLabel={t("Close", "ዝጋ", "Cufi")}
      footer={
        hasLines ? (
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleConfirm}
            icon={<RotateCcw className="h-4 w-4" />}
          >
            {t("Add to cart", "ወደ ቅርጫት ጨምር", "Gara Gaariitti Dabali")} ·{" "}
            {plan?.totalQuantity}{" "}
            {plan?.totalQuantity === 1
              ? t("item", "እቃ", "meeshaa")
              : t("items", "እቃዎች", "meeshaalee")}
          </Button>
        ) : plan ? (
          <Button
            variant="outline"
            size="md"
            fullWidth
            onClick={handleBrowse}
            icon={<Utensils className="h-4 w-4" />}
          >
            {t("Browse menu", "ምናሌ ይመልከቱ", "Menyuu Ilaali")}
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-4">
        {foodsQuery.isLoading && (
          <div role="status" className="space-y-4">
            <p className="flex items-center gap-2 text-xs text-on-surface-muted">
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
              {t(
                "Checking what's still available…",
                "አሁንም የሚገኙትን በመፈተሽ ላይ…",
                "Kan amma illee argamu ilaalchaa jira…",
              )}
            </p>
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="space-y-2.5 rounded-xl border border-outline-variant/50 p-3.5"
              >
                <Skeleton height={14} width="62%" />
                <Skeleton height={10} width="38%" />
              </div>
            ))}
          </div>
        )}

        {foodsQuery.isError && (
          <div
            role="alert"
            className="space-y-3 rounded-xl border border-danger/30 bg-danger-container/70 p-4 text-xs text-on-danger-container"
          >
            <p className="flex items-start gap-2 font-semibold leading-relaxed">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              {t(
                "Could not load the current menu. Check your connection and try again.",
                "አሁኑን ምናሌ መጫን አልተቻለም። ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
                "Menyuu ammaa fe'uu hin dandeenye. Wal qunnamtii kee ilaaliitii irra deebi'ii yaali.",
              )}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void foodsQuery.refetch()}
              loading={foodsQuery.isFetching}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              {t("Try again", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
            </Button>
          </div>
        )}

        {plan && (
          <>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "We match your previous order to the current menu. Unavailable items are skipped and every change is shown before you add to cart.",
                "ቀዳሚውን ትዕዛዝዎን ከአሁኑ ምናሌ ጋር እናመሳስላለን። የማይገኙ እቃዎች ይዘለላሉ፣ ማንኛውም ለውጥም ወደ ቅርጫት ከመጨመርዎ በፊት ይታያል።",
                "Ajaja duraanii kee menyuu ammaa waliin walsimsiisna. Meeshaaleen hin argamne ni darbamu, jijjiiramni hundi gaarii keetti dabaluu kee dura ni agarsiifama.",
              )}
            </p>

            <WarningsList warnings={plan.warnings} />

            {plan.reselect.length > 0 && (
              <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-container/50 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-warning-container">
                  <AlertTriangle
                    className="h-3.5 w-3.5"
                    aria-hidden="true"
                  />
                  {t(
                    "Choose options again",
                    "አማራጮችን በድጋሚ ይምረጡ",
                    "Filannoo irra deebi'ii filadhu",
                  )}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-muted">
                  {t(
                    "These items need new choices before they can be added to your cart.",
                    "እነዚህ እቃዎች ወደ ቅርጫትዎ ከመጨመራቸው በፊት አዲስ ምርጫ ያስፈልጋቸዋል።",
                    "Meeshaaleen kunniin gara gaarii keetti dabalatanii dura filannoo haaraa barbaadu.",
                  )}
                </p>
                <ul className="space-y-2">
                  {plan.reselect.map((entry, index) => (
                    <li
                      key={`${entry.food.id}-${index}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline-variant/50 bg-surface-container-lowest px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-on-surface">
                          <span className="mr-1.5 tabular-nums text-on-surface-muted">
                            {entry.quantity}×
                          </span>
                          {t(
                            entry.food.name,
                            entry.food.nameAm ?? entry.food.name,
                            entry.food.nameOm ?? entry.food.name,
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-on-surface-muted">
                          {entry.reason === "options_required"
                            ? t(
                                "This dish now requires options.",
                                "ይህ ምግብ አሁን አማራጮችን ይፈልጋል።",
                                "Nyaanni kun amma filannoo barbaada.",
                              )
                            : t(
                                "Some of the options you chose are no longer available.",
                                "የመረጧቸው አንዳንድ አማራጮች ከእንግዲህ አይገኙም።",
                                "Filannoonni tokko tokko filattan hin argaman.",
                              )}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleRechoose(entry.food)}
                      >
                        {t(
                          "Choose options",
                          "አማራጮችን ይምረጡ",
                          "Filannoo filadhu",
                        )}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {plan.lines.length === 0 && plan.reselect.length === 0 ? (
              <EmptyState
                compact
                icon={<Utensils className="h-6 w-6" aria-hidden="true" />}
                title={t(
                  "None of these items are available",
                  "ከዚህ ውስጥ ምንም እቃ አይገኝም",
                  "Meeshaaleen kana keessaa tokkoon tokkoon hin argamu",
                )}
                description={t(
                  "They may be sold out or no longer on the menu at this branch. Browse the menu for something new.",
                  "አልቀሩም ወይም በዚህ ቅርንጫፍ ከምናሌው ላይ አይገኙም። አዲስ ነገር ለማግኘት ምናሌውን ይመልከቱ።",
                  "Hin jiran ykn damee kana irratti menyuu irraa hin argaman. Wanti haaraa argachuuf menyuu ilaali.",
                )}
              />
            ) : (
              <ul className="space-y-2">
                {plan.lines.map((line, index) => {
                  const selected = buildSelectedOptions(
                    line.food,
                    line.selectedOptionIds,
                  );
                  const unitPrice = computeUnitPrice(line.food.price, selected);
                  const optionNames = selected.map((option) =>
                    t(
                      option.optionName,
                      option.optionNameAm ?? option.optionName,
                      option.optionNameOm ?? option.optionName,
                    ),
                  );
                  return (
                    <li
                      key={`${line.food.id}-${index}`}
                      className="rounded-xl border border-outline-variant/60 bg-surface-container-low/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug text-on-surface">
                            <span className="mr-1.5 tabular-nums text-on-surface-muted">
                              {line.quantity}×
                            </span>
                            {t(
                              line.food.name,
                              line.food.nameAm ?? line.food.name,
                              line.food.nameOm ?? line.food.name,
                            )}
                          </p>
                          {optionNames.length > 0 && (
                            <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-muted">
                              {optionNames.join(" · ")}
                            </p>
                          )}
                          {line.notes && (
                            <p className="mt-1 text-[11px] text-on-surface-faint">
                              {t("Note", "ማስታወሻ", "Yaadannoo")}:{" "}
                              {line.notes}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 text-sm font-bold tabular-nums text-on-surface">
                          {formatCurrency(unitPrice * line.quantity)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {plan.removedCount > 0 && (
              <p className="text-[11px] text-on-surface-faint">
                {t(
                  "Some items from your previous order were removed.",
                  "ከቀዳሚው ትዕዛዝዎ አንዳንድ እቃዎች ተወግደዋል።",
                  "Meeshaaleen tokko tokko ajaja duraanii kee keessaa haqaman.",
                )}
              </p>
            )}

            {hasLines && (
              <p className="rounded-lg bg-surface-container-low px-3 py-2 text-[11px] leading-relaxed text-on-surface-muted">
                {t(
                  "Final prices are confirmed at checkout.",
                  "የመጨረሻዎቹ ዋጋዎች በክፍያው ጊዜ ይረጋገጣሉ።",
                  "Gatiin dhumaa yeroo kaffaltii mirkanaa'a.",
                )}
              </p>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
