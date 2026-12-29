"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  Clock,
  Info,
  MapPin,
  MessageSquarePlus,
  PencilLine,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  User,
  Utensils,
} from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi, type CreateOrderInput } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type { OrderType, PublicBranch } from "@/types";
import { formatCurrency } from "@/lib/format";
import { saveRecentOrder } from "@/lib/recentOrder";
import {
  clearCheckoutMemory,
  loadCheckoutMemory,
  saveCheckoutMemory,
} from "@/lib/checkoutMemory";
import {
  analyzeCartAgainstMenu,
  calculateLocalQuote,
  CHECKOUT_FIELD_IDS,
  firstInvalidCheckoutField,
  formatPhoneInput,
  mapCheckoutServerError,
  resolveQuoteGateError,
  validateCheckout,
  type CheckoutField,
  type CheckoutFieldError,
  type CheckoutFieldErrors,
} from "@/lib/checkout";
import Button from "@/components/shared/Button";
import BranchChooserModal from "@/components/customer/BranchChooserModal";
import CheckoutProgress from "@/components/customer/checkout/CheckoutProgress";
import OrderSummaryContent from "@/components/customer/checkout/OrderSummaryContent";
import EmptyState from "@/components/shared/EmptyState";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import Modal from "@/components/shared/Modal";
import { OfflineIndicator } from "@/components/shared/OfflineIndicator";
import { Skeleton } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";

const CartSheet = dynamic(() => import("@/components/customer/CartSheet"), {
  ssr: false,
});

function generateRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

/* ─── Main checkout page ────────────────────────────────────────────────── */

export default function CheckoutPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const { toast } = useToast();
  const {
    cart,
    totalItems,
    totalAmount,
    removeFromCart,
    clearCart,
    tableNumber,
    setTableNumber,
    branchId,
    setBranchId,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("PICKUP");
  const [orderTypeTouched, setOrderTypeTouched] = useState(false);
  const [deliveryZoneName, setDeliveryZoneName] = useState("");
  const [deliveryLine1, setDeliveryLine1] = useState("");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [orderNoteOpen, setOrderNoteOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const [errors, setErrors] = useState<CheckoutFieldErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<CheckoutField, boolean>>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<CheckoutFieldError | null>(
    null,
  );
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [branchConfirmOpen, setBranchConfirmOpen] = useState(false);
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);

  const requestIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);
  const memoryHydratedRef = useRef(false);

  const branchQuery = useQuery({
    queryKey: ["checkoutBranch", branchId],
    queryFn: () => publicApi.getRestaurant(branchId),
    enabled: Boolean(branchId),
    staleTime: 60_000,
  });
  const branch = branchQuery.data;

  const foodsQuery = useQuery({
    queryKey: ["checkoutFoods", branchId],
    queryFn: () => publicApi.getFoods({ branchId }),
    enabled: Boolean(branchId),
    staleTime: 30_000,
  });

  const branchesQuery = useQuery({
    queryKey: ["publicBranches"],
    queryFn: () => publicApi.getBranches(),
    enabled: Boolean(branchId),
    staleTime: 60_000,
  });

  const menuHref = branch?.slug
    ? `/b/${branch.slug}`
    : branchId
      ? `/?branchId=${branchId}`
      : "/";

  // Default to dine-in when the customer arrived from a table QR.
  useEffect(() => {
    if (!orderTypeTouched && tableNumber) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrderType("DINE_IN");
    }
  }, [tableNumber, orderTypeTouched]);

  // Hydrate remembered customer details once, without overriding later edits.
  useEffect(() => {
    if (memoryHydratedRef.current || typeof window === "undefined") return;
    memoryHydratedRef.current = true;
    const memory = loadCheckoutMemory();
    if (!memory) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCustomerName(memory.customerName);
    if (memory.customerPhone) {
      setCustomerPhone(formatPhoneInput(memory.customerPhone));
    }
    setDeliveryZoneName(memory.deliveryZoneName);
    setDeliveryLine1(memory.deliveryLine1);
    setDeliveryLandmark(memory.deliveryLandmark);
  }, []);

  const activeZones = useMemo(
    () =>
      (branch?.deliveryZones ?? []).filter((zone) => zone.isActive !== false),
    [branch?.deliveryZones],
  );
  const selectedZone = activeZones.find(
    (zone) => zone.name === deliveryZoneName,
  );
  const deliveryEnabled = Boolean(branch?.deliveryEnabled);
  const branchClosed =
    Boolean(branch) &&
    (branch?.isOpen === false || branch?.isAcceptingOrders === false);

  // Drop a remembered zone that is not offered by the loaded branch.
  useEffect(() => {
    if (!branch || !deliveryZoneName) return;
    if (activeZones.some((zone) => zone.name === deliveryZoneName)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeliveryZoneName("");
  }, [activeZones, branch, deliveryZoneName]);

  const localValidation = validateCheckout({
    customerName,
    customerPhone,
    orderType,
    tableNumber,
    deliveryEnabled,
    zoneNames: activeZones.map((zone) => zone.name),
    deliveryZoneName,
    deliveryLine1,
    itemCount: cart.length,
  });

  const errorText = (code: CheckoutFieldError): string => {
    switch (code) {
      case "branchClosed":
        return t(
          "This branch is not accepting orders right now. Please try again when it reopens.",
          "ይህ ቅርንጫፍ አሁን ትዕዛዝ አይቀበልም። እባክዎ ሲከፈት እንደገና ይሞክሩ።",
          "Dameen kun yeroo ammaa ajajawwan hin fudhatu. Maaloo yeroo banamu irra deebi'ii yaali.",
        );
      case "deliveryDisabled":
        return t(
          "This branch does not offer delivery. Choose pickup or dine-in instead.",
          "ይህ ቅርንጫፍ ማድረስ አይሰጥም። በምትኩ መውሰድ ወይም በቦታው ይምረጡ።",
          "Dameen kun geessuu hin kennu. Bakka sanaa fudhachuu ykn asitti nyaachuu filadhu.",
        );
      case "zoneRequired":
        return t(
          "Choose a delivery zone.",
          "የማድረሻ ዞን ይምረጡ።",
          "Zoonii geessuu filadhu.",
        );
      case "addressRequired":
        return t(
          "Enter your delivery address.",
          "የማድረሻ አድራሻዎን ያስገቡ።",
          "Teessoo geessuu kee galchi.",
        );
      case "addressTooShort":
        return t(
          "Enter a more complete address — building, street or area.",
          "የበለጠ ሙሉ አድራሻ ያስገቡ — ህንፃ፣ መንገድ ወይም አካባቢ።",
          "Teessoo guutuu galchi — ijaarsa, daandii ykn naannoo.",
        );
      case "tableInvalid":
        return t(
          "Enter a valid table number (a whole number) or leave it blank.",
          "ትክክለኛ የጠረጴዛ ቁጥር ያስገቡ (ሙሉ ቁጥር) ወይም ባዶ ይተውት።",
          "Lakkoofsa minjaa sirrii galchi (lakkoofsa guutuu) ykn duwwaa dhiisi.",
        );
      case "nameRequired":
        return t(
          "Please enter your name.",
          "እባክዎ ስምዎን ያስገቡ።",
          "Maaloo maqaa kee galchi.",
        );
      case "nameTooShort":
        return t(
          "Please enter your full name.",
          "እባክዎ ሙሉ ስምዎን ያስገቡ።",
          "Maaloo maqaa kee guutuu galchi.",
        );
      case "phoneRequired":
        return t(
          "Please enter your phone number.",
          "እባክዎ የስልክ ቁጥርዎን ያስገቡ።",
          "Maaloo lakkoofsa bilbilaa kee galchi.",
        );
      case "phoneInvalid":
        return t(
          "Enter a valid Ethiopian mobile number, e.g. 0911 234 567.",
          "ትክክለኛ የኢትዮጵያ ሞባይል ቁጥር ያስገቡ፣ ለምሳሌ 0911 234 567።",
          "Lakkoofsa mobaayilii Itoophiyaa sirrii galchi, fkn 0911 234 567.",
        );
      case "itemsEmpty":
        return t(
          "Your cart is empty.",
          "ቅርጫትዎ ባዶ ነው።",
          "Gaariin kee duwwaa jira.",
        );
      case "itemsChanged":
        return t(
          "Some items or options changed. Review your cart and try again.",
          "አንዳንድ እቃዎች ወይም አማራጮች ተለውጠዋል። ቅርጫትዎን ይመልከቱና እንደገና ይሞክሩ።",
          "Meeshaalee ykn filannoonni tokko tokko jijjiiraman. Gaarii kee ilaaliitii irra deebi'ii yaali.",
        );
      case "minOrder":
        return t(
          "Your subtotal is below the minimum order for this delivery zone.",
          "የእቃ ድምርዎ ለዚህ የማድረሻ ዞን ከዝቅተኛው ትዕዛዝ በታች ነው።",
          "Ida'amni meeshaalee kee voorii geessuu kanaaf gadi aanaa ajajaa gadi ta'eera.",
        );
      case "quotePending":
        return t(
          "Wait for the total to be calculated before continuing.",
          "ከመቀጠልዎ በፊት ጠቅላላው እስኪሰላ ይጠብቁ።",
          "Osoo hin itti fufin dura waliigalli akka shallagamu eegi.",
        );
      case "quoteError":
        return t(
          "Could not calculate the total. Please try again.",
          "ድምሩን ማስላት አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
          "Waliigala shallaguu hin dandeenye. Maaloo irra deebi'ii yaali.",
        );
      default:
        return t(
          "Could not place the order. Please try again.",
          "ትዕዛዙን ማድረግ አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
          "Ajaja kennuu hin dandeenye. Maaloo irra deebi'ii yaali.",
        );
    }
  };

  const showError = (field: CheckoutField) =>
    Boolean(errors[field] && (submitted || touched[field]));

  const focusField = (field: CheckoutField | null) => {
    if (!field || typeof document === "undefined") return;
    let targetId = CHECKOUT_FIELD_IDS[field];
    if (
      field === "quote" &&
      typeof window !== "undefined" &&
      window.matchMedia("(min-width: 1024px)").matches
    ) {
      targetId = "checkout-summary-desktop";
    }
    const element = document.getElementById(targetId);
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "center" });
    if (typeof (element as HTMLElement).focus === "function") {
      (element as HTMLElement).focus({ preventScroll: true });
    }
  };

  const markBlur = (field: CheckoutField) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => {
      const next = { ...prev };
      if (localValidation[field]) next[field] = localValidation[field];
      else delete next[field];
      return next;
    });
  };

  const clearFieldError = (field: CheckoutField) => {
    setServerError((current) =>
      current === "branchClosed" ? current : null,
    );
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  /* ─── Server quote ─────────────────────────────────────────────────── */

  const quoteItems = useMemo(
    () =>
      cart.map((item) => ({
        foodId: item.food.id,
        quantity: item.quantity,
        notes: item.notes?.trim() ? item.notes.trim() : undefined,
        selectedOptionIds: item.selectedOptions.map((option) => option.optionId),
      })),
    [cart],
  );
  const quoteKey = quoteItems
    .map(
      (item) =>
        `${item.foodId}:${item.quantity}:${(item.selectedOptionIds ?? []).join(",")}`,
    )
    .join("|");

  const zoneValid =
    orderType !== "DELIVERY" ||
    activeZones.some((zone) => zone.name === deliveryZoneName);
  const quoteEnabled =
    Boolean(branchId) && cart.length > 0 && zoneValid && !branchClosed;

  const localQuote = useMemo(
    () =>
      calculateLocalQuote({
        subtotal: totalAmount,
        itemCount: totalItems,
        deliveryFee:
          orderType === "DELIVERY" && selectedZone ? selectedZone.fee : 0,
        zoneName:
          orderType === "DELIVERY" && selectedZone
            ? selectedZone.name
            : undefined,
        taxRate: branch?.taxRate,
      }),
    [branch?.taxRate, orderType, selectedZone, totalAmount, totalItems],
  );

  const quoteQuery = useQuery({
    queryKey: [
      "orderQuote",
      branchId,
      orderType,
      orderType === "DELIVERY" ? deliveryZoneName : "",
      quoteKey,
    ],
    queryFn: () =>
      publicApi.quoteOrder({
        branchId,
        orderType,
        deliveryZoneName:
          orderType === "DELIVERY" ? deliveryZoneName : undefined,
        items: quoteItems,
      }),
    enabled: quoteEnabled,
    retry: false,
    staleTime: 10_000,
  });

  const quote = quoteQuery.data;
  const displayQuote = quote ?? localQuote;
  const isEstimate = !quote;
  const quotePending =
    !quoteQuery.isError &&
    quoteEnabled &&
    (quoteQuery.isFetching || quoteQuery.isPending || !quote);
  const quoteMappedError =
    quoteQuery.error instanceof ApiError
      ? mapCheckoutServerError({
          message: quoteQuery.error.message,
          code: quoteQuery.error.code,
          status: quoteQuery.error.status,
        })
      : null;
  const quoteErrorMessage = quoteQuery.isError
    ? quoteMappedError
      ? errorText(quoteMappedError.code)
      : errorText("quoteError")
    : null;
  const quoteGateError = resolveQuoteGateError(
    quotePending,
    quoteQuery.isError ? (quoteMappedError?.code ?? "quoteError") : null,
  );
  const quotePlaceholder =
    orderType === "DELIVERY" && !zoneValid
      ? t(
          "Choose a delivery zone to see delivery fee and total.",
          "የማድረሻ ክፍያውንና ጠቅላላውን ለማየት የማድረሻ ዞን ይምረጡ።",
          "Kaffaltii geessuu fi waliigala ilaaluuf zoonii geessuu filadhu.",
        )
      : null;

  // On mobile, reveal the summary panel when a quote error needs attention.
  useEffect(() => {
    if (!quoteErrorMessage) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSummaryOpen(true);
  }, [quoteErrorMessage]);

  /* ─── Cart vs live menu issues ─────────────────────────────────────── */

  const cartIssues = useMemo(
    () =>
      foodsQuery.data
        ? analyzeCartAgainstMenu(cart, foodsQuery.data)
        : [],
    [cart, foodsQuery.data],
  );
  const blockingIssues = cartIssues.filter(
    (issue) => issue.kind !== "price_changed",
  );
  const priceChanged = cartIssues.some(
    (issue) => issue.kind === "price_changed",
  );
  const blockedLineIds = useMemo(
    () => Array.from(new Set(blockingIssues.map((issue) => issue.lineId))),
    [blockingIssues],
  );

  /* ─── Idempotency key resets when the payload changes ──────────────── */

  const payloadSignature = useMemo(
    () =>
      JSON.stringify({
        branchId,
        orderType,
        tableNumber: orderType === "DINE_IN" ? tableNumber.trim() : "",
        deliveryZoneName:
          orderType === "DELIVERY" ? deliveryZoneName : "",
        deliveryLine1: orderType === "DELIVERY" ? deliveryLine1.trim() : "",
        deliveryLandmark:
          orderType === "DELIVERY" ? deliveryLandmark.trim() : "",
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        orderNote: orderNote.trim(),
        items: cart.map((item) => [
          item.lineKey,
          item.food.id,
          item.quantity,
          (item.notes ?? "").trim(),
          item.selectedOptions.map((option) => option.optionId),
        ]),
      }),
    [
      branchId,
      orderType,
      tableNumber,
      deliveryZoneName,
      deliveryLine1,
      deliveryLandmark,
      customerName,
      customerPhone,
      orderNote,
      cart,
    ],
  );

  useEffect(() => {
    requestIdRef.current = null;
  }, [payloadSignature]);

  const createOrderMutation = useMutation({
    mutationFn: (input: CreateOrderInput) => publicApi.createOrder(input),
    onSuccess: (order) => {
      saveRecentOrder({
        token: order.publicToken,
        orderNumber: order.orderNumber,
        branchId,
        total: order.total,
        createdAt: order.createdAt,
      });
      saveCheckoutMemory({
        customerName,
        customerPhone,
        deliveryZoneName,
        deliveryLine1,
        deliveryLandmark,
      });
      clearCart();
      requestIdRef.current = null;
      router.push(`/order/${order.publicToken}`);
    },
    onError: (error: Error) => {
      const apiError = error instanceof ApiError ? error : null;
      const mapped = mapCheckoutServerError({
        message: error.message,
        code: apiError?.code,
        status: apiError?.status,
      });
      if (mapped.field) {
        setSubmitted(true);
        setTouched((prev) => ({ ...prev, [mapped.field!]: true }));
        setErrors((prev) => ({ ...prev, [mapped.field!]: mapped.code }));
        focusField(mapped.field);
        toast({
          type: "error",
          title: t(
            "Please review your order",
            "እባክዎ ትዕዛዝዎን ይመልከቱ",
            "Maaloo ajaja kee ilaali",
          ),
          description: errorText(mapped.code),
        });
        return;
      }
      setServerError(mapped.code);
      toast({
        type: mapped.code === "branchClosed" ? "warning" : "error",
        title:
          mapped.code === "branchClosed"
            ? t(
                "Branch is closed",
                "ቅርንጫፉ ተዘግቷል",
                "Dameen cufameera",
              )
            : t(
                "Could not place the order",
                "ትዕዛዙን ማድረግ አልተቻለም",
                "Ajaja kennuu hin dandeenye",
              ),
        description:
          mapped.code === "serverGeneric" && error.message
            ? error.message
            : errorText(mapped.code),
      });
    },
  });

  const submitting = createOrderMutation.isPending;

  const submitDisabled =
    submitting ||
    branchClosed ||
    cart.length === 0 ||
    blockingIssues.length > 0 ||
    Boolean(quoteGateError) ||
    !zoneValid;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || createOrderMutation.isPending) return;
    setSubmitted(true);
    setServerError(null);

    const clientErrors = { ...localValidation };
    if (quoteGateError) {
      clientErrors.quote = quoteGateError;
    }
    if (blockingIssues.length > 0 && !clientErrors.items) {
      clientErrors.items = "itemsChanged";
    }

    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      focusField(firstInvalidCheckoutField(clientErrors));
      if (clientErrors.quote) {
        toast({
          type: "warning",
          title: t(
            "Total is not ready yet",
            "ጠቅላላው ገና አልተዘጋጀም",
            "Waliigalli amma hin qophaa'in",
          ),
          description: errorText(clientErrors.quote),
        });
      }
      return;
    }

    if (!branchId) {
      setServerError("serverGeneric");
      return;
    }

    // Confirm the receiving branch right before creating the order and showing
    // payment instructions — after creation the order's branch is fixed.
    setBranchConfirmOpen(true);
  };

  const submitOrder = () => {
    if (!branchId || submittingRef.current || createOrderMutation.isPending) {
      return;
    }

    if (!requestIdRef.current) {
      requestIdRef.current = generateRequestId();
    }

    const payload: CreateOrderInput = {
      branchId,
      orderType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      items: quoteItems,
      notes: orderNote.trim() || undefined,
      clientRequestId: requestIdRef.current,
    };

    if (orderType === "DINE_IN") {
      if (/^\d+$/.test(tableNumber.trim()) && Number(tableNumber.trim()) >= 1) {
        payload.tableNumber = Number(tableNumber.trim());
      }
    }

    if (orderType === "DELIVERY") {
      payload.deliveryZoneName = deliveryZoneName;
      payload.deliveryAddress = {
        line1: deliveryLine1.trim(),
        landmark: deliveryLandmark.trim() || undefined,
        phone: customerPhone.trim(),
      };
    }

    submittingRef.current = true;
    createOrderMutation.mutate(payload, {
      onSettled: () => {
        submittingRef.current = false;
      },
    });
  };

  const confirmBranchAndSubmit = () => {
    setBranchConfirmOpen(false);
    submitOrder();
  };

  const handleChooseAnotherBranch = (next: PublicBranch) => {
    setBranchPickerOpen(false);
    if (!branchId || next.id === branchId) return;
    // Keep customer name, phone and delivery address for the next checkout.
    // Only branch-specific values — cart, table number and delivery zone — are
    // cleared, because menus, tables and zones belong to the old branch.
    const remembered = saveCheckoutMemory({
      customerName,
      customerPhone,
      deliveryZoneName: "",
      deliveryLine1,
      deliveryLandmark,
    });
    if (!remembered) clearCheckoutMemory();
    clearCart();
    setTableNumber("");
    setDeliveryZoneName("");
    setBranchId(next.id);
    router.push(`/b/${next.slug}`);
  };

  const selectOrderType = (value: OrderType) => {
    setOrderTypeTouched(true);
    setOrderType(value);
    clearFieldError("orderType");
    clearFieldError("tableNumber");
    clearFieldError("deliveryZoneName");
    clearFieldError("deliveryLine1");
  };

  const removeAffectedLines = () => {
    for (const lineId of blockedLineIds) removeFromCart(lineId);
    clearFieldError("items");
  };

  const submitLabel = submitting
    ? t(
        "Placing order…",
        "ትዕዛዝ በማስቀመጥ ላይ…",
        "Ajaja kennamaa jira…",
      )
    : t(
        "Continue to Payment",
        "ወደ ክፍያ ቀጥል",
        "Gara Kaffaltiitti Itti Fufi",
      );

  const inputBaseClass =
    "w-full rounded-xl border bg-surface-container-lowest px-3.5 py-3 text-sm text-on-surface placeholder:text-on-surface-faint transition-colors focus:outline-none focus:ring-2";

  const fieldClass = (field: CheckoutField) =>
    `${inputBaseClass} ${
      showError(field)
        ? "border-danger focus:border-danger focus:ring-danger/15"
        : "border-outline-variant/80 focus:border-primary focus:ring-primary/15"
    }`;

  const renderFieldError = (field: CheckoutField) =>
    showError(field) && errors[field] ? (
      <p
        id={`${CHECKOUT_FIELD_IDS[field]}-error`}
        className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-danger"
      >
        <AlertCircle
          className="mt-px h-3.5 w-3.5 shrink-0"
          aria-hidden="true"
        />
        <span>{errorText(errors[field]!)}</span>
      </p>
    ) : null;

  const orderTypeOptionClass = (selected: boolean, disabled = false) =>
    `relative flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all ${
      selected
        ? "border-primary bg-primary-container/60 text-on-primary-container shadow-xs ring-1 ring-primary/25"
        : "border-outline-variant/80 bg-surface-container-lowest text-on-surface-muted hover:border-primary/50 hover:bg-surface-container-low"
    } ${disabled ? "cursor-not-allowed opacity-45 hover:border-outline-variant/80 hover:bg-surface-container-lowest" : ""}`;

  /* ─── Loading / empty / branch gate states ─────────────────────────── */

  if (!branchId) {
    return (
      <div className="min-h-screen bg-surface font-sans text-on-surface">
        <a href="#main-content" className="skip-link">
          {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
        </a>
        <OfflineIndicator />
        <header className="sticky top-0 z-40 border-b border-outline-variant/60 bg-surface/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
            </Link>
            <LanguageSwitcher />
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-lg px-4 py-16">
          <EmptyState
            illustration
            icon={<Store className="h-8 w-8" aria-hidden="true" />}
            title={t(
              "Choose a branch first",
              "መጀመሪያ ቅርንጫፍ ይምረጡ",
              "Duraan damee filadhu",
            )}
            description={t(
              "Open a branch menu so we know which kitchen prepares your order.",
              "ትዕዛዝዎን የሚያዘጋጀውን ኩሽና እንድናውቅ የቅርንጫፍ ምናሌ ይክፈቱ።",
              "Ajajni kee kushina kam akka qopheessu beekuuf menyuu damee bani.",
            )}
          />
          <div className="text-center">
            <Link
              href="/"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs"
            >
              {t("Choose a Branch", "ቅርንጫፍ ይምረጡ", "Damee Filadhu")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-surface font-sans text-on-surface">
        <a href="#main-content" className="skip-link">
          {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
        </a>
        <OfflineIndicator />
        <header className="sticky top-0 z-40 border-b border-outline-variant/60 bg-surface/85 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link
              href={menuHref}
              className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
            </Link>
            <LanguageSwitcher />
          </div>
        </header>
        <main id="main-content" className="mx-auto max-w-lg px-4 py-16">
          <EmptyState
            illustration
            icon={<Utensils className="h-8 w-8" aria-hidden="true" />}
            title={t(
              "Your cart is empty",
              "ቅርጫትዎ ባዶ ነው",
              "Gaariin kee duwwaa jira",
            )}
            description={t(
              "Browse the menu and add a few dishes to get started.",
              "እባክዎ ምናሌውን ይዩና አንዳንድ ምግቦችን በመጨመር ይጀምሩ።",
              "Menyuu ilaaliitii jalqabuuf nyaatota muraasa dabali.",
            )}
          />
          <div className="text-center">
            <Link
              href={menuHref}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs"
            >
              {t("Browse Menu", "ምናሌ ይመልከቱ", "Menyuu Ilaali")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const branchName = branch
    ? t(
        branch.name,
        branch.nameAm ?? branch.name,
        branch.nameOm ?? branch.name,
      )
    : undefined;

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface pb-32 lg:pb-14">
      <a href="#main-content" className="skip-link">
        {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
      </a>
      <OfflineIndicator />

      {/* Compact sticky header */}
      <header className="sticky top-0 z-40 border-b border-outline-variant/60 bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href={menuHref}
            className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface-muted transition-colors hover:text-on-surface"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-xs font-bold text-on-surface sm:inline-flex">
              <ShoppingBag className="h-4 w-4 text-primary" aria-hidden="true" />
              {t("Checkout", "ክፍያ", "Kaffaltii")}
            </span>
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-7"
      >
        <CheckoutProgress current="details" />

        {branchQuery.isLoading && !branch ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-4">
              <Skeleton height={84} className="w-full" radius="xl" />
              <Skeleton height={260} className="w-full" radius="xl" />
              <Skeleton height={200} className="w-full" radius="xl" />
            </div>
            <Skeleton height={340} className="hidden w-full lg:block" radius="xl" />
          </div>
        ) : branchQuery.isError && !branch ? (
          <div className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-8 text-center shadow-xs">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-danger" aria-hidden="true" />
            <h1 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Could not load branch details",
                "የቅርንጫፍ መረጃ መጫን አልተቻለም",
                "Bal'ina damee fe'uu hin dandeenye",
              )}
            </h1>
            <p className="mt-1.5 text-sm text-on-surface-muted">
              {t(
                "Check your connection and try again.",
                "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
                "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali.",
              )}
            </p>
            <div className="mt-4 flex justify-center">
              <Button
                variant="outline"
                onClick={() => void branchQuery.refetch()}
                icon={<RefreshCw className="h-4 w-4" />}
              >
                {t("Try again", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]"
          >
            {/* ─── Left column: details ─────────────────────────────── */}
            <div className="min-w-0 space-y-5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
                  {t("Checkout", "ክፍያ", "Kaffaltii")}
                </p>
                <h1 className="font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-on-surface sm:text-3xl">
                  {t(
                    "Complete your order",
                    "ትዕዛዝዎን ያጠናቅቁ",
                    "Ajaja kee xumuri",
                  )}
                </h1>
                <p className="mt-1 text-sm leading-relaxed text-on-surface-muted">
                  {t(
                    "Confirm how and where you want it, then continue to payment.",
                    "እንዴትና የት እንዲደርስዎ ያረጋግጡ፣ ከዚያ ወደ ክፍያ ይቀጥሉ።",
                    "Akkamii fi eessatti akka barbaaddu mirkaneessiitii gara kaffaltiitti itti fufi.",
                  )}
                </p>
              </div>

              {branch && (
                <section
                  aria-labelledby="checkout-branch-heading"
                  className="rounded-2xl border border-primary/30 bg-primary-container/40 p-4 shadow-xs sm:p-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                        {t(
                          "Ordering from",
                          "እየታዘዙበት ቅርንጫፍ",
                          "Damee irraa ajajaa jirta",
                        )}
                      </p>
                      <div className="flex items-start gap-2">
                        <Store
                          className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <h2
                            id="checkout-branch-heading"
                            className="font-display text-lg font-semibold leading-tight text-on-surface"
                          >
                            {branchName}
                          </h2>
                          {branch.address && (
                            <p className="mt-0.5 flex items-start gap-1.5 text-xs text-on-surface-muted">
                              <MapPin
                                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{branch.address}</span>
                            </p>
                          )}
                          {branch.phone && (
                            <a
                              href={`tel:${branch.phone}`}
                              className="mt-1 inline-flex h-11 items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:text-primary-light"
                            >
                              <Phone
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span className="tabular-nums">{branch.phone}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBranchPickerOpen(true)}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 self-start rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:bg-surface-container-low"
                    >
                      <Store
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      {t("Change branch", "ቅርንጫፍ ቀይር", "Damee Jijjiiri")}
                    </button>
                  </div>
                </section>
              )}

              {(branchClosed || serverError === "branchClosed") && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-2xl border border-warning/35 bg-warning-container p-4 text-on-warning-container"
                >
                  <Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold">
                      {t(
                        "This branch is not accepting orders right now.",
                        "ይህ ቅርንጫፍ አሁን ትዕዛዝ አይቀበልም።",
                        "Dameen kun yeroo ammaa ajajawwan hin fudhatu.",
                      )}
                    </p>
                    <p className="text-xs leading-relaxed opacity-80">
                      {t(
                        "You can still build your cart, but orders can only be placed once the branch reopens.",
                        "ቅርጫትዎን መሙላት ይችላሉ፣ ነገር ግን ቅርንጫፉ እስኪከፈት ድረስ ትዕዛዝ ማስቀመጥ አይቻልም።",
                        "Ammallee gaarii kee guutuu dandeessa, garuu dameen yeroo irra deebi'ee banamu qofa ajaja kennuu dandeessa.",
                      )}
                    </p>
                  </div>
                </div>
              )}

              {serverError && serverError !== "branchClosed" && (
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger-container/70 p-4 text-xs font-semibold text-on-danger-container"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorText(serverError)}</span>
                </div>
              )}

              {/* 1 — Fulfilment / order type */}
              <section
                id={CHECKOUT_FIELD_IDS.orderType}
                tabIndex={-1}
                aria-labelledby="order-type-heading"
                className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-4 shadow-xs outline-none sm:p-5"
              >
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-on-primary-container">
                    1
                  </span>
                  <h2
                    id="order-type-heading"
                    className="font-display text-lg font-semibold text-on-surface"
                  >
                    {t(
                      "How would you like your order?",
                      "ትዕዛዝዎን እንዴት ይፈልጋሉ?",
                      "Ajaja kee akkamitti barbaadda?",
                    )}
                  </h2>
                </div>

                <div
                  role="radiogroup"
                  aria-labelledby="order-type-heading"
                  className="grid grid-cols-3 gap-2.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={orderType === "DINE_IN"}
                    onClick={() => selectOrderType("DINE_IN")}
                    className={orderTypeOptionClass(orderType === "DINE_IN")}
                  >
                    <Utensils className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-bold">
                      {t("Dine-in", "በቦታው", "Asitti Nyaachuu")}
                    </span>
                    <span className="text-[10px] leading-snug opacity-75">
                      {t(
                        "At your table",
                        "በጠረጴዛዎ ላይ",
                        "Minjaa kee irratti",
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={orderType === "PICKUP"}
                    onClick={() => selectOrderType("PICKUP")}
                    className={orderTypeOptionClass(orderType === "PICKUP")}
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-bold">
                      {t("Pickup", "መውሰድ", "Fudhachuu")}
                    </span>
                    <span className="text-[10px] leading-snug opacity-75">
                      {t(
                        "Collect at counter",
                        "ከቆጣሪው ይውሰዱ",
                        "Kawaa irraa fudhadhu",
                      )}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={orderType === "DELIVERY"}
                    disabled={!deliveryEnabled}
                    onClick={() => selectOrderType("DELIVERY")}
                    className={orderTypeOptionClass(
                      orderType === "DELIVERY",
                      !deliveryEnabled,
                    )}
                  >
                    <Truck className="h-4 w-4" aria-hidden="true" />
                    <span className="text-xs font-bold">
                      {t("Delivery", "ማድረስ", "Geessuu")}
                    </span>
                    <span className="text-[10px] leading-snug opacity-75">
                      {deliveryEnabled
                        ? t("To your door", "ወደ ቤትዎ", "Gara mana keetti")
                        : t("Unavailable", "አይገኝም", "Hin argamu")}
                    </span>
                  </button>
                </div>

                {showError("orderType") && errors.orderType && (
                  <div
                    id={`${CHECKOUT_FIELD_IDS.orderType}-error`}
                    role="alert"
                    className="mt-3 rounded-xl border border-warning/35 bg-warning-container/70 px-3 py-2.5 text-[11px] font-semibold text-on-warning-container"
                  >
                    {errorText(errors.orderType)}
                  </div>
                )}

                {orderType === "DINE_IN" && (
                  <div className="mt-4 space-y-2 border-t border-outline-variant/50 pt-4">
                    <label
                      htmlFor="checkout-table"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      {t(
                        "Table number (optional)",
                        "የጠረጴዛ ቁጥር (አማራጭ)",
                        "Lakkoofsa Minjaa (filannoo)",
                      )}
                    </label>
                    <input
                      id="checkout-table"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={tableNumber}
                      aria-invalid={showError("tableNumber") || undefined}
                      aria-describedby={
                        showError("tableNumber")
                          ? "checkout-table-error"
                          : "checkout-table-hint"
                      }
                      onChange={(event) => {
                        const next = event.target.value
                          .replace(/[^\d]/g, "")
                          .slice(0, 4);
                        setTableNumber(next);
                        clearFieldError("tableNumber");
                      }}
                      onBlur={() => markBlur("tableNumber")}
                      placeholder={t("e.g. 7", "ለምሳሌ 7", "fkn 7")}
                      className={fieldClass("tableNumber")}
                    />
                    {renderFieldError("tableNumber")}
                    {!showError("tableNumber") && (
                      <p
                        id="checkout-table-hint"
                        className="text-[11px] leading-relaxed text-on-surface-faint"
                      >
                        {t(
                          "Optional — enter the number printed on your table if you have one, or leave it blank.",
                          "አማራጭ — በጠረጴዛዎ ላይ የተጻፈ ቁጥር ካለ ያስገቡ፣ አለበለዚያ ባዶ ይተውት።",
                          "Filannoo — lakkoofsi minjaa kee irratti maxxanfame yoo jiraate galchi, yoo hin jiraanne duwwaa dhiisi.",
                        )}
                      </p>
                    )}
                  </div>
                )}

                {orderType === "DELIVERY" && (
                  <div className="mt-4 space-y-4 border-t border-outline-variant/50 pt-4">
                    {!deliveryEnabled ? (
                      <p className="rounded-xl border border-warning/35 bg-warning-container/60 px-3 py-2.5 text-[11px] text-on-warning-container">
                        {errorText("deliveryDisabled")}
                      </p>
                    ) : activeZones.length === 0 ? (
                      <p className="rounded-xl border border-warning/35 bg-warning-container/60 px-3 py-2.5 text-[11px] text-on-warning-container">
                        {t(
                          "Delivery zones are not configured for this branch yet. Choose pickup or dine-in instead.",
                          "ለዚህ ቅርንጫፍ የማድረሻ ዞኖች ገና አልተዋቀሩም። በምትኩ መውሰድ ወይም በቦታው ይምረጡ።",
                          "Damee kanaaf zoonota geessuu amma hin qindaa'in. Bakka sanaa fudhachuu ykn asitti nyaachuu filadhu.",
                        )}
                      </p>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="delivery-zone"
                            className="mb-1.5 block text-xs font-semibold text-on-surface"
                          >
                            {t(
                              "Delivery zone",
                              "የማድረሻ ዞን",
                              "Zoonii geessuu",
                            )}
                          </label>
                          <select
                            id="delivery-zone"
                            value={deliveryZoneName}
                            aria-invalid={
                              showError("deliveryZoneName") || undefined
                            }
                            aria-describedby={
                              showError("deliveryZoneName")
                                ? "delivery-zone-error"
                                : undefined
                            }
                            onChange={(event) => {
                              setDeliveryZoneName(event.target.value);
                              clearFieldError("deliveryZoneName");
                            }}
                            onBlur={() => markBlur("deliveryZoneName")}
                            className={fieldClass("deliveryZoneName")}
                          >
                            <option value="">
                              {t(
                                "Choose your zone",
                                "ዞንዎን ይምረጡ",
                                "Zoonii kee filadhu",
                              )}
                            </option>
                            {activeZones.map((zone) => (
                              <option key={zone.name} value={zone.name}>
                                {zone.name} — {formatCurrency(zone.fee)}
                                {zone.minOrder > 0
                                  ? ` · ${t(
                                      "min",
                                      "ዝቅተኛ",
                                      "daq",
                                    )} ${formatCurrency(zone.minOrder)}`
                                  : ""}
                              </option>
                            ))}
                          </select>
                          {renderFieldError("deliveryZoneName")}

                          {selectedZone && (
                            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-on-surface-muted">
                              <span className="inline-flex items-center gap-1.5">
                                <Info
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                {t(
                                  "Delivery fee",
                                  "የማድረሻ ክፍያ",
                                  "Kaffaltii Geessuu",
                                )}{" "}
                                <span className="font-semibold tabular-nums text-on-surface">
                                  {formatCurrency(selectedZone.fee)}
                                </span>
                              </span>
                              {selectedZone.minOrder > 0 && (
                                <span>
                                  {t(
                                    "Minimum subtotal",
                                    "ዝቅተኛ የእቃ ድምር",
                                    "Ida'ama gadi aanaa",
                                  )}{" "}
                                  <span className="font-semibold tabular-nums text-on-surface">
                                    {formatCurrency(selectedZone.minOrder)}
                                  </span>
                                </span>
                              )}
                            </p>
                          )}
                        </div>

                        {branch?.deliveryHours && (
                          <p className="flex items-center gap-1.5 text-[11px] text-on-surface-muted">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {t(
                              "Delivery hours",
                              "የማድረሻ ሰዓታት",
                              "Sa'aatii geessuu",
                            )}
                            : {branch.deliveryHours}
                          </p>
                        )}

                        <div>
                          <label
                            htmlFor="delivery-line1"
                            className="mb-1.5 block text-xs font-semibold text-on-surface"
                          >
                            {t(
                              "Delivery address",
                              "የማድረሻ አድራሻ",
                              "Teessoo geessuu",
                            )}
                          </label>
                          <textarea
                            id="delivery-line1"
                            rows={2}
                            maxLength={300}
                            value={deliveryLine1}
                            aria-invalid={
                              showError("deliveryLine1") || undefined
                            }
                            aria-describedby={
                              showError("deliveryLine1")
                                ? "delivery-line1-error"
                                : undefined
                            }
                            onChange={(event) => {
                              setDeliveryLine1(event.target.value);
                              clearFieldError("deliveryLine1");
                            }}
                            onBlur={() => markBlur("deliveryLine1")}
                            placeholder={t(
                              "House number, street, area…",
                              "የቤት ቁጥር፣ መንገድ፣ አካባቢ…",
                              "Lakkoofsa Manaa, daandii, naannoo…",
                            )}
                            className={`${fieldClass("deliveryLine1")} resize-y`}
                          />
                          {renderFieldError("deliveryLine1")}
                        </div>

                        <div>
                          <label
                            htmlFor="delivery-landmark"
                            className="mb-1.5 block text-xs font-semibold text-on-surface"
                          >
                            {t(
                              "Landmark (optional)",
                              "መለያ ምልክት (አማራጭ)",
                              "Mallattoo iddoo (filannoo)",
                            )}
                          </label>
                          <input
                            id="delivery-landmark"
                            maxLength={200}
                            value={deliveryLandmark}
                            onChange={(event) =>
                              setDeliveryLandmark(event.target.value)
                            }
                            placeholder={t(
                              "Near a known place or building",
                              "በሚታወቅ ቦታ ወይም ህንፃ አጠገብ",
                              "Bakka beekamaa ykn ijaarsa dhihoo",
                            )}
                            className={`${inputBaseClass} border-outline-variant/80 focus:border-primary focus:ring-primary/15`}
                          />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </section>

              {/* 2 — Contact details */}
              <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-4 shadow-xs sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-container text-[11px] font-bold text-on-primary-container">
                    2
                  </span>
                  <h2 className="font-display text-lg font-semibold text-on-surface">
                    {t("Your details", "የእርስዎ መረጃ", "Bal'ina Kee")}
                  </h2>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="customer-name"
                      className="mb-1.5 block text-xs font-semibold text-on-surface"
                    >
                      {t("Full name", "ሙሉ ስም", "Maqaa Guutuu")}
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-faint"
                        aria-hidden="true"
                      />
                      <input
                        id="customer-name"
                        type="text"
                        autoComplete="name"
                        maxLength={120}
                        value={customerName}
                        aria-invalid={showError("customerName") || undefined}
                        aria-describedby={
                          showError("customerName")
                            ? "customer-name-error"
                            : undefined
                        }
                        onChange={(event) => {
                          setCustomerName(event.target.value);
                          clearFieldError("customerName");
                        }}
                        onBlur={() => markBlur("customerName")}
                        placeholder={t("Your name", "ስምዎ", "Maqaa Kee")}
                        className={`${fieldClass("customerName")} pl-9`}
                      />
                    </div>
                    {renderFieldError("customerName")}
                  </div>

                  <div>
                    <label
                      htmlFor="customer-phone"
                      className="mb-1.5 block text-xs font-semibold text-on-surface"
                    >
                      {t(
                        "Phone number",
                        "የስልክ ቁጥር",
                        "Lakkoofsa Bilbilaa",
                      )}
                    </label>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-faint"
                        aria-hidden="true"
                      />
                      <input
                        id="customer-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={20}
                        value={customerPhone}
                        aria-invalid={showError("customerPhone") || undefined}
                        aria-describedby={
                          showError("customerPhone")
                            ? "customer-phone-error"
                            : "customer-phone-hint"
                        }
                        onChange={(event) => {
                          setCustomerPhone(formatPhoneInput(event.target.value));
                          clearFieldError("customerPhone");
                        }}
                        onBlur={() => markBlur("customerPhone")}
                        placeholder="0911 234 567"
                        className={`${fieldClass("customerPhone")} pl-9`}
                      />
                    </div>
                    {renderFieldError("customerPhone")}
                    {!showError("customerPhone") && (
                      <p
                        id="customer-phone-hint"
                        className="mt-1.5 text-[11px] leading-relaxed text-on-surface-faint"
                      >
                        {t(
                          "We only use this to contact you about this order.",
                          "ይህን ቁጥር ስለዚህ ትዕዛዝ ብቻ ለማግኘት እንጠቀማለን።",
                          "Kana fayyadamnuu qofa waa'ee ajaja kanaa si qunnamuuf.",
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 border-t border-outline-variant/50 pt-2">
                  <button
                    type="button"
                    onClick={() => setOrderNoteOpen((open) => !open)}
                    aria-expanded={orderNoteOpen}
                    aria-controls="order-note-panel"
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg text-xs font-semibold text-primary transition-colors hover:text-primary-light"
                  >
                    <MessageSquarePlus
                      className="h-3.5 w-3.5"
                      aria-hidden="true"
                    />
                    {orderNote.trim()
                      ? t(
                          "Edit order note",
                          "የትዕዛዝ ማስታወሻ ያስተካክሉ",
                          "Yaadannoo ajajaa sirreessi",
                        )
                      : t(
                          "Add order note",
                          "የትዕዛዝ ማስታወሻ ያክሉ",
                          "Yaadannoo ajajaa dabali",
                        )}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        orderNoteOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {!orderNoteOpen && orderNote.trim() && (
                    <p className="truncate text-[11px] text-on-surface-muted">
                      {orderNote.trim()}
                    </p>
                  )}
                  {orderNoteOpen && (
                    <div id="order-note-panel" className="mt-1">
                      <label htmlFor="order-note" className="sr-only">
                        {t(
                          "Order note (optional)",
                          "የትዕዛዝ ማስታወሻ (አማራጭ)",
                          "Yaadannoo ajajaa (filannoo)",
                        )}
                      </label>
                      <textarea
                        id="order-note"
                        rows={2}
                        maxLength={500}
                        value={orderNote}
                        onChange={(event) => setOrderNote(event.target.value)}
                        placeholder={t(
                          "Anything else the branch should know?",
                          "ቅርንጫፉ ማወቅ ያለበት ሌላ ነገር አለ?",
                          "Dameen wanti biraa beekuu qabu jiraa?",
                        )}
                        className={`${inputBaseClass} resize-y border-outline-variant/80 focus:border-primary focus:ring-primary/15`}
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Compact items summary — full editing stays in CartSheet */}
              <section
                id={CHECKOUT_FIELD_IDS.items}
                tabIndex={-1}
                className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-xs outline-none"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
                      <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-on-surface">
                        {t("Your items", "የእርስዎ እቃዎች", "Meeshaalee Kee")}
                      </h2>
                      <p className="mt-0.5 text-xs text-on-surface-muted">
                        <span className="tabular-nums">{totalItems}</span>{" "}
                        {totalItems === 1
                          ? t("item", "እቃ", "meeshaa")
                          : t("items", "እቃዎች", "meeshaalee")}{" "}
                        ·{" "}
                        <span className="font-semibold tabular-nums text-on-surface">
                          {formatCurrency(
                            displayQuote ? displayQuote.subtotal : totalAmount,
                          )}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
                  >
                    <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(
                      "View / edit",
                      "ይመልከቱ / ያስተካክሉ",
                      "Ilaali / sirreessi",
                    )}
                  </button>
                </div>

                {blockingIssues.length > 0 && (
                  <div
                    role="alert"
                    className="mx-4 mb-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-warning/35 bg-warning-container/70 p-3.5 text-[11px] text-on-warning-container sm:mx-5"
                  >
                    <p className="flex min-w-0 flex-1 items-start gap-2 leading-relaxed">
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {t(
                          "Some items in your cart are sold out or their options changed. Remove the highlighted items to continue.",
                          "በቅርጫትዎ ውስጥ አንዳንድ እቃዎች አልቀሩም ወይም አማራጮቻቸው ተለውጠዋል። ለመቀጠል ምልክት የተደረገባቸውን ያስወግዱ።",
                          "Meeshaaleen tokko tokko gaarii kee keessaa hin jiran ykn filannoonni isaanii jijjiiraman. Itti fufuuf kan mallattoo qaban haqi.",
                        )}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={removeAffectedLines}
                      className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-warning/35 bg-surface-container-lowest px-3 text-[11px] font-bold text-on-surface transition-colors hover:bg-surface-container-low"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t(
                        "Remove affected items",
                        "የተጎዱትን እቃዎች አስወግድ",
                        "Meeshaalee miidhaman haqi",
                      )}
                    </button>
                  </div>
                )}

                {priceChanged && blockingIssues.length === 0 && (
                  <p className="mx-4 mb-4 flex items-start gap-2 rounded-xl border border-info/25 bg-info-container/60 px-3 py-2.5 text-[11px] leading-relaxed text-on-info-container sm:mx-5">
                    <Info
                      className="mt-px h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {t(
                        "Some menu prices changed. Your summary reflects the latest branch prices.",
                        "አንዳንድ የምናሌ ዋጋዎች ተለውጠዋል። ማጠቃለያዎ አዲሶቹን የቅርንጫፍ ዋጋዎች ያሳያል።",
                        "Gatiin nyaatota tokko tokko jijjiirameera. Cuunfaan kee gatii damee haaraa agarsiisa.",
                      )}
                    </span>
                  </p>
                )}

                {showError("items") && errors.items && (
                  <p
                    id="checkout-items-error"
                    role="alert"
                    className="mx-4 mb-4 flex items-start gap-2 rounded-xl border border-danger/30 bg-danger-container/60 p-3 text-[11px] font-semibold text-on-danger-container sm:mx-5"
                  >
                    <AlertCircle
                      className="mt-px h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    {errorText(errors.items)}
                  </p>
                )}
              </section>

              {/* Mobile collapsible summary */}
              <section
                id={CHECKOUT_FIELD_IDS.quote}
                tabIndex={-1}
                className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-xs outline-none lg:hidden"
              >
                <button
                  type="button"
                  onClick={() => setSummaryOpen((open) => !open)}
                  aria-expanded={summaryOpen}
                  aria-controls="mobile-summary-body"
                  className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
                >
                  <span>
                    <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                      {t("Order summary", "የትዕዛዝ ማጠቃለያ", "Cuunfaa Ajajaa")}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-on-surface">
                      {displayQuote
                        ? formatCurrency(displayQuote.total)
                        : t(
                            "Calculating…",
                            "በማስላት ላይ…",
                            "Shallagaa jira…",
                          )}
                      {quotePending && (
                        <RefreshCw
                          className="h-3.5 w-3.5 animate-spin text-on-surface-muted"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-muted">
                    {summaryOpen
                      ? t("Hide", "ደብቅ", "Dhoksi")
                      : t("View", "ይመልከቱ", "Ilaali")}
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        summaryOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>
                {summaryOpen && (
                  <div
                    id="mobile-summary-body"
                    className="border-t border-outline-variant/50 p-4"
                  >
                    <OrderSummaryContent
                      quote={displayQuote}
                      quoteFetching={quoteQuery.isFetching}
                      quotePending={quotePending}
                      quoteErrorMessage={quoteErrorMessage}
                      quotePlaceholder={quotePlaceholder}
                      isEstimate={isEstimate}
                      totalItems={totalItems}
                      onRetry={() => void quoteQuery.refetch()}
                    />
                  </div>
                )}
              </section>
            </div>

            {/* ─── Right column: sticky summary (desktop) ───────────── */}
            <aside className="hidden lg:block">
              <div className="sticky top-24">
                <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-semibold text-on-surface">
                      {t("Order summary", "የትዕዛዝ ማጠቃለያ", "Cuunfaa Ajajaa")}
                    </h2>
                    {branchName && (
                      <span className="truncate text-[11px] font-semibold text-on-surface-muted">
                        {branchName}
                      </span>
                    )}
                  </div>
                  <div id="checkout-summary-desktop" tabIndex={-1} className="outline-none">
                    <OrderSummaryContent
                      quote={displayQuote}
                      quoteFetching={quoteQuery.isFetching}
                      quotePending={quotePending}
                      quoteErrorMessage={quoteErrorMessage}
                      quotePlaceholder={quotePlaceholder}
                      isEstimate={isEstimate}
                      totalItems={totalItems}
                      onRetry={() => void quoteQuery.refetch()}
                    />
                  </div>

                  {showError("quote") && errors.quote && (
                    <p
                      id="checkout-summary-error"
                      role="alert"
                      className="mt-3 rounded-xl border border-danger/30 bg-danger-container/60 p-3 text-[11px] font-semibold text-on-danger-container"
                    >
                      {errorText(errors.quote)}
                    </p>
                  )}

                  <div className="mt-4 space-y-2">
                    <Button
                      type="submit"
                      size="lg"
                      fullWidth
                      loading={submitting}
                      disabled={submitDisabled}
                      icon={<ShieldCheck className="h-4 w-4" />}
                    >
                      {submitLabel}
                    </Button>
                    <p className="text-center text-[11px] leading-relaxed text-on-surface-faint">
                      {t(
                        "No payment is taken yet — you'll transfer and submit your reference on the next step.",
                        "እስካሁን ምንም ክፍያ አልተወሰደም — በሚቀጥለው ደረጃ ያስተላልፉና ማጣቀሻዎን ያስገቡ።",
                        "Ammaaf kaffaltiin hin fudhatamne — tarkaanfii itti aanu irratti dabarsiitii wabii kee galchi.",
                      )}
                    </p>
                  </div>
                </section>
              </div>
            </aside>

            {/* Mobile sticky total + CTA */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/70 bg-surface-container-lowest/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(36,26,21,0.08)] backdrop-blur-md lg:hidden">
              <div className="mx-auto flex max-w-xl items-center gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-on-surface-muted">
                    {t("Total", "ጠቅላላ", "Waliigala")}
                  </p>
                  {displayQuote ? (
                    <div className="flex items-center gap-1.5">
                      <p className="font-display text-xl font-semibold leading-tight tabular-nums text-primary">
                        {formatCurrency(displayQuote.total)}
                      </p>
                      {quotePending && (
                        <RefreshCw
                          className="h-3.5 w-3.5 animate-spin text-on-surface-muted"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-on-surface-muted">
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          quoteQuery.isFetching ? "animate-spin" : ""
                        }`}
                        aria-hidden="true"
                      />
                      {t("Calculating…", "በማስላት ላይ…", "Shallagaa jira…")}
                    </div>
                  )}
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="flex-1"
                  loading={submitting}
                  disabled={submitDisabled}
                  icon={<ShieldCheck className="h-4 w-4" />}
                >
                  {submitLabel}
                </Button>
              </div>
            </div>
          </form>
        )}
      </main>

      <Modal
        isOpen={branchConfirmOpen}
        onClose={() => setBranchConfirmOpen(false)}
        title={t(
          "Is this branch correct?",
          "ይህ ቅርንጫፍ ትክክል ነው?",
          "Dameen kun sirrii qabaa?",
        )}
        description={t(
          "Your order and payment will go to this branch. You can switch to another branch before continuing.",
          "ትዕዛዝዎና ክፍያዎ ወደዚህ ቅርንጫፍ ይሄዳሉ። ከመቀጠልዎ በፊት ወደ ሌላ ቅርንጫፍ መቀየር ይችላሉ።",
          "Ajajni fi kaffaltiin kee gara damee kanaatti ni deemu. Itti fufuu kee dura gara damee biraatti jijjiiruu dandeessa.",
        )}
        size="sm"
        closeLabel={t("Close", "ዝጋ", "Cufi")}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-primary/30 bg-primary-container/40 p-4">
            <div className="flex items-start gap-3">
              <Store
                className="mt-0.5 h-5 w-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-lg font-semibold text-on-surface">
                  {branchName}
                </p>
                {branch?.address && (
                  <p className="text-xs text-on-surface-muted">
                    {branch.address}
                  </p>
                )}
                {branch?.phone && (
                  <p className="text-xs text-on-surface-muted tabular-nums">
                    {branch.phone}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              onClick={confirmBranchAndSubmit}
              fullWidth
              className="min-h-11"
              icon={<ShieldCheck className="h-4 w-4" />}
            >
              {t(
                "Yes, continue to payment",
                "አዎ፣ ወደ ክፍያ ቀጥል",
                "Eeyyee, gara kaffaltiitti itti fufi",
              )}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setBranchConfirmOpen(false);
                setBranchPickerOpen(true);
              }}
              fullWidth
              className="min-h-11"
              icon={<Store className="h-4 w-4" />}
            >
              {t(
                "Choose another branch",
                "ሌላ ቅርንጫፍ ይምረጡ",
                "Damee biraa filadhaa",
              )}
            </Button>
          </div>
        </div>
      </Modal>

      <BranchChooserModal
        isOpen={branchPickerOpen}
        onClose={() => setBranchPickerOpen(false)}
        branches={branchesQuery.data ?? []}
        currentBranchId={branchId}
        title={t("Choose a branch", "ቅርንጫፍ ይምረጡ", "Damee Filadhaa")}
        description={t(
          "Switching branches clears your current cart and opens that branch's menu.",
          "ቅርንጫፍ መቀየር የአሁኑን ቅርጫትዎን ያጸዳል እና የዚያን ቅርንጫፍ ምናሌ ይከፍታል።",
          "Damee jijjiiruun gaarii kee ammaa haqee menyuu damee sanaa ni bana.",
        )}
        cancelLabel={t("Cancel", "ሰርዝ", "Haqi")}
        onSelect={handleChooseAnotherBranch}
      />

      {cartOpen && branch && (
        <CartSheet
          isOpen
          onClose={() => setCartOpen(false)}
          upsellFoods={[]}
          closed={branchClosed}
          taxRate={branch.taxRate}
          checkoutMode
          onOpenFood={(food) => {
            setCartOpen(false);
            const separator = menuHref.includes("?") ? "&" : "?";
            router.push(
              `${menuHref}${separator}item=${encodeURIComponent(food.id)}`,
            );
          }}
        />
      )}
    </div>
  );
}
