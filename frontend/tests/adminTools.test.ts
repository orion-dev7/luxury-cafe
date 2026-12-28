import { describe, expect, it, vi } from "vitest";
import type { PrintProfile, PublicOrder, ReportSummary } from "@/types";
import {
  countIncompleteFoods,
  filterFoodsByCompleteness,
  foodCompleteness,
  moveArrayItem,
  setPrimaryArrayItem,
} from "@/lib/adminEditor";
import {
  CROP_ASPECT_RATIOS,
  DEFAULT_CROP_TRANSFORM,
  clampCropTransform,
  cropOutputSize,
  cropRect,
} from "@/lib/imageCrop";
import {
  addisDateKey,
  comparePercent,
  formatReportHour,
  isValidDateKey,
  monthStartKey,
  reportPresetRange,
  reportSummaryDeltas,
  resolveReportRange,
  shiftDateKey,
} from "@/lib/adminReports";
import {
  clampPaletteIndex,
  filterPaletteBranches,
  filterPaletteFoods,
  filterPaletteNav,
  filterPaletteOrders,
  nextPaletteIndex,
  type PaletteNavItem,
} from "@/lib/adminPalette";
import {
  ADMIN_AUTO_PRINT_KEY,
  getAdminAutoPrintSnapshot,
  getServerAdminAutoPrintSnapshot,
  isAdminAutoPrintEnabled,
  parseAutoPrintPreference,
  resetAdminAutoPrintState,
  setAdminAutoPrintEnabled,
  subscribeAdminAutoPrint,
} from "@/lib/adminAutoPrint";
import {
  buildReceiptOrderView,
  receiptNetTotal,
  receiptPaperWidth,
  selectReceiptItemName,
  selectReceiptOptionName,
} from "@/lib/receipt";

describe("menu editor helpers", () => {
  it("reports missing Amharic and Oromo name/description fields", () => {
    const missingBoth = foodCompleteness({
      nameAm: "  ",
      descriptionAm: "",
      nameOm: "Buna",
      descriptionOm: null as unknown as string,
    });
    expect(missingBoth.complete).toBe(false);
    expect(missingBoth.missingCount).toBe(3);
    expect(missingBoth.missingByLanguage.am).toEqual([
      "nameAm",
      "descriptionAm",
    ]);
    expect(missingBoth.missingByLanguage.om).toEqual(["descriptionOm"]);
    expect(missingBoth.missingLanguages).toEqual(["am", "om"]);

    const complete = foodCompleteness({
      nameAm: "ቡና",
      descriptionAm: "ጥሩ ቡና",
      nameOm: "Buna",
      descriptionOm: "Buna gaarii",
    });
    expect(complete.complete).toBe(true);
    expect(complete.missingCount).toBe(0);
    expect(complete.missingLanguages).toEqual([]);
  });

  it("counts and filters incomplete foods without mutating input", () => {
    const foods = [
      { id: "a", nameAm: "ሀ", descriptionAm: "ሀ", nameOm: "a", descriptionOm: "a" },
      { id: "b", nameAm: "በ", descriptionAm: "", nameOm: "b", descriptionOm: "b" },
      { id: "c", nameAm: "", descriptionAm: "", nameOm: "", descriptionOm: "" },
    ];
    expect(countIncompleteFoods(foods)).toBe(2);
    const filtered = filterFoodsByCompleteness(foods, true);
    expect(filtered.map((food) => food.id)).toEqual(["b", "c"]);
    expect(filtered).not.toBe(foods);
    expect(filterFoodsByCompleteness(foods, false).map((f) => f.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("moves array items and promotes a primary image safely", () => {
    expect(moveArrayItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveArrayItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
    expect(moveArrayItem(["a", "b"], 0, 0)).toEqual(["a", "b"]);
    expect(setPrimaryArrayItem(["a", "b", "c"], 2)).toEqual(["c", "a", "b"]);
    expect(setPrimaryArrayItem(["a", "b"], 0)).toEqual(["a", "b"]);
    expect(setPrimaryArrayItem(["a", "b"], 9)).toEqual(["a", "b"]);
  });
});

describe("image crop helpers", () => {
  it("clamps transform values and falls back to 4:3", () => {
    const clamped = clampCropTransform({
      aspect: "bad" as never,
      zoom: 99,
      offsetX: -5,
      offsetY: Number.NaN,
    });
    expect(clamped.aspect).toBe("4:3");
    expect(clamped.zoom).toBe(3);
    expect(clamped.offsetX).toBe(-1);
    expect(clamped.offsetY).toBe(-1);

    expect(CROP_ASPECT_RATIOS["1:1"]).toBe(1);
    expect(DEFAULT_CROP_TRANSFORM.zoom).toBe(1);
  });

  it("centers crops for aspect/zoom and respects pan limits", () => {
    expect(cropRect(1600, 1200, { aspect: "4:3", zoom: 1, offsetX: 0, offsetY: 0 })).toEqual({
      sx: 0,
      sy: 0,
      sw: 1600,
      sh: 1200,
    });

    const square = cropRect(1600, 1200, {
      aspect: "1:1",
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });
    expect(square).toEqual({ sx: 200, sy: 0, sw: 1200, sh: 1200 });

    const zoomed = cropRect(1600, 1200, {
      aspect: "1:1",
      zoom: 2,
      offsetX: 0,
      offsetY: 0,
    });
    expect(zoomed.sw).toBeCloseTo(600);
    expect(zoomed.sh).toBeCloseTo(600);
    expect(zoomed.sx).toBeCloseTo(500);
    expect(zoomed.sy).toBeCloseTo(300);

    const panned = cropRect(1600, 1200, {
      aspect: "1:1",
      zoom: 2,
      offsetX: 5,
      offsetY: -5,
    });
    expect(panned.sx).toBeCloseTo(1000);
    expect(panned.sy).toBeCloseTo(0);

    expect(cropRect(0, 100, DEFAULT_CROP_TRANSFORM)).toEqual({
      sx: 0,
      sy: 0,
      sw: 0,
      sh: 0,
    });
  });

  it("bounds output dimensions to the max size", () => {
    expect(cropOutputSize({ sx: 0, sy: 0, sw: 3200, sh: 1600 }, 1600)).toEqual({
      width: 1600,
      height: 800,
    });
    expect(cropOutputSize({ sx: 0, sy: 0, sw: 800, sh: 600 }, 1600)).toEqual({
      width: 800,
      height: 600,
    });
    expect(cropOutputSize({ sx: 0, sy: 0, sw: 0, sh: 0 })).toEqual({
      width: 0,
      height: 0,
    });
  });
});

describe("report presets and comparison helpers", () => {
  it("computes Addis Ababa calendar dates across UTC day boundaries", () => {
    expect(addisDateKey(new Date("2026-06-15T20:59:59.000Z"))).toBe("2026-06-15");
    expect(addisDateKey(new Date("2026-06-15T21:00:00.000Z"))).toBe("2026-06-16");
    expect(addisDateKey(new Date("2026-12-31T21:30:00.000Z"))).toBe("2027-01-01");
  });

  it("shifts date keys timezone-safely across months, years and leap days", () => {
    expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDateKey("2024-03-01", -1)).toBe("2024-02-29");
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("not-a-date", 1)).toBe("not-a-date");
    expect(monthStartKey("2026-06-15")).toBe("2026-06-01");
    expect(isValidDateKey("2026-02-30")).toBe(false);
    expect(isValidDateKey("2026-02-28")).toBe(true);
  });

  it("builds inclusive preset ranges in Addis time", () => {
    const now = new Date("2026-06-15T10:00:00.000Z");
    expect(reportPresetRange("today", now)).toEqual({
      from: "2026-06-15",
      to: "2026-06-15",
    });
    expect(reportPresetRange("yesterday", now)).toEqual({
      from: "2026-06-14",
      to: "2026-06-14",
    });
    expect(reportPresetRange("last7", now)).toEqual({
      from: "2026-06-09",
      to: "2026-06-15",
    });
    expect(reportPresetRange("thisMonth", now)).toEqual({
      from: "2026-06-01",
      to: "2026-06-15",
    });

    const monthStart = new Date("2026-07-01T08:00:00.000Z");
    expect(reportPresetRange("yesterday", monthStart)).toEqual({
      from: "2026-06-30",
      to: "2026-06-30",
    });
    expect(reportPresetRange("thisMonth", monthStart)).toEqual({
      from: "2026-07-01",
      to: "2026-07-01",
    });
  });

  it("validates custom ranges and resolves presets", () => {
    expect(
      resolveReportRange({ preset: "today", now: new Date("2026-06-15T10:00:00Z") }),
    ).toEqual({ from: "2026-06-15", to: "2026-06-15", valid: true });

    expect(
      resolveReportRange({ preset: "custom", from: "2026-06-10", to: "2026-06-15" }),
    ).toEqual({ from: "2026-06-10", to: "2026-06-15", valid: true });
    expect(
      resolveReportRange({ preset: "custom", from: "2026-06-16", to: "2026-06-15" }).valid,
    ).toBe(false);
    expect(
      resolveReportRange({ preset: "custom", from: "2026-06-01", to: "" }).valid,
    ).toBe(false);
    expect(
      resolveReportRange({ preset: "custom", from: "bad", to: "2026-06-01" }).valid,
    ).toBe(false);
  });

  it("formats report hour ranges including midnight wraparound", () => {
    expect(formatReportHour(0)).toBe("00:00–01:00");
    expect(formatReportHour(9)).toBe("09:00–10:00");
    expect(formatReportHour(23)).toBe("23:00–00:00");
  });

  it("matches backend percent comparison edge cases", () => {
    expect(comparePercent(120, 100)).toBe(20);
    expect(comparePercent(100, 120)).toBe(-16.7);
    expect(comparePercent(0, 0)).toBe(0);
    expect(comparePercent(10, 0)).toBeNull();
    expect(comparePercent(Number.NaN, 100)).toBe(-100);
  });

  it("computes summary deltas for every report metric", () => {
    const current: ReportSummary = {
      orderCount: 10,
      revenue: 1150,
      vat: 150,
      deliveryFees: 50,
      avgOrder: 115,
      from: "2026-06-09",
      to: "2026-06-15",
    };
    const previous: ReportSummary = {
      orderCount: 8,
      revenue: 920,
      vat: 120,
      deliveryFees: 40,
      avgOrder: 115,
      from: "2026-06-02",
      to: "2026-06-08",
    };
    const deltas = reportSummaryDeltas(current, previous);
    expect(deltas.revenue.current).toBe(1150);
    expect(deltas.revenue.previous).toBe(920);
    expect(deltas.revenue.percent).toBe(25);
    expect(deltas.orderCount.percent).toBe(25);
    expect(deltas.avgOrder.percent).toBe(0);
    expect(deltas.vat.percent).toBe(25);
    expect(deltas.deliveryFees.percent).toBe(25);
  });
});

describe("command palette filtering", () => {
  const nav: PaletteNavItem[] = [
    {
      id: "foods",
      href: "/admin/foods",
      label: ["Foods", "ምግቦች", "Nyaatota"],
      section: ["Menu", "ምናሌ", "Menyuu"],
      keywords: ["dishes", "menu"],
    },
    {
      id: "orders",
      href: "/admin/orders",
      label: ["Orders", "ትዕዛዞች", "Ajajawwan"],
      section: ["Operations", "ክንውኖች", "Hojiiwwan"],
    },
  ];

  it("filters pages in any language, section or keyword", () => {
    expect(filterPaletteNav("", nav)).toHaveLength(2);
    expect(filterPaletteNav("ምግብ", nav).map((item) => item.id)).toEqual(["foods"]);
    expect(filterPaletteNav("ajajawwan", nav).map((item) => item.id)).toEqual([
      "orders",
    ]);
    expect(filterPaletteNav("menu", nav).map((item) => item.id)).toEqual(["foods"]);
    expect(filterPaletteNav("nothing", nav)).toEqual([]);
  });

  it("filters branches and foods trilingually", () => {
    const branches = [
      { id: "", name: ["All Branches", "ሁሉም ቅርንጫፎች", "Dameewwan Hunda"] as [string, string, string], isAll: true },
      { id: "b1", name: ["Bole", "ቦሌ", "Boolee"] as [string, string, string] },
    ];
    expect(filterPaletteBranches("bole", branches).map((b) => b.id)).toEqual(["b1"]);
    expect(filterPaletteBranches("ቦሌ", branches).map((b) => b.id)).toEqual(["b1"]);
    expect(filterPaletteBranches("dameewwan", branches).map((b) => b.id)).toEqual([""]);

    const foods = [
      { id: "f1", branchId: "b1", name: "Doro Wat", nameAm: "ዶሮ ወጥ", nameOm: "Doro Waatii", categoryName: "Mains" },
      { id: "f2", branchId: "b1", name: "Coffee", nameAm: "ቡና", nameOm: "Buna", categoryName: "Drinks" },
    ];
    expect(filterPaletteFoods("doro", foods).map((f) => f.id)).toEqual(["f1"]);
    expect(filterPaletteFoods("ቡና", foods).map((f) => f.id)).toEqual(["f2"]);
    expect(filterPaletteFoods("buna", foods).map((f) => f.id)).toEqual(["f2"]);
    expect(filterPaletteFoods("drinks", foods).map((f) => f.id)).toEqual(["f2"]);
  });

  it("filters orders by number, name or phone digits", () => {
    const orders = [
      { id: "o1", branchId: "b1", orderNumber: "1042", customerName: "Selam", customerPhone: "+251 911 234 567" },
      { id: "o2", branchId: "b1", orderNumber: "2001", customerName: "Dawit", customerPhone: "+251 922 000 111" },
    ];
    expect(filterPaletteOrders("", orders)).toEqual([]);
    expect(filterPaletteOrders("1042", orders).map((o) => o.id)).toEqual(["o1"]);
    expect(filterPaletteOrders("0911234567", orders).map((o) => o.id)).toEqual(["o1"]);
    expect(filterPaletteOrders("911234", orders).map((o) => o.id)).toEqual(["o1"]);
    expect(filterPaletteOrders("dawit", orders).map((o) => o.id)).toEqual(["o2"]);
    expect(filterPaletteOrders("999", orders)).toEqual([]);
  });

  it("wraps keyboard selection and clamps stale indices", () => {
    expect(nextPaletteIndex(-1, 1, 3)).toBe(0);
    expect(nextPaletteIndex(-1, -1, 3)).toBe(2);
    expect(nextPaletteIndex(2, 1, 3)).toBe(0);
    expect(nextPaletteIndex(0, -1, 3)).toBe(2);
    expect(nextPaletteIndex(0, 1, 0)).toBe(-1);
    expect(clampPaletteIndex(5, 3)).toBe(2);
    expect(clampPaletteIndex(-4, 3)).toBe(0);
    expect(clampPaletteIndex(1, 0)).toBe(-1);
  });
});

describe("auto-print device preference", () => {
  it("parses stored values like the sound store", () => {
    expect(parseAutoPrintPreference("1")).toBe(true);
    expect(parseAutoPrintPreference("true")).toBe(true);
    expect(parseAutoPrintPreference("0")).toBe(false);
    expect(parseAutoPrintPreference(null)).toBe(false);
    expect(ADMIN_AUTO_PRINT_KEY).toBe("dms_admin_auto_print_v1");
    expect(getServerAdminAutoPrintSnapshot()).toBe(false);
  });

  it("stores the preference in memory and notifies subscribers", () => {
    resetAdminAutoPrintState();
    const listener = vi.fn();
    const unsubscribe = subscribeAdminAutoPrint(listener);
    expect(isAdminAutoPrintEnabled()).toBe(false);
    expect(getAdminAutoPrintSnapshot()).toBe(false);

    setAdminAutoPrintEnabled(true);
    expect(isAdminAutoPrintEnabled()).toBe(true);
    expect(getAdminAutoPrintSnapshot()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    setAdminAutoPrintEnabled(false);
    expect(isAdminAutoPrintEnabled()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    resetAdminAutoPrintState();
  });
});

describe("shared receipt helpers", () => {
  it("derives net total safely from a VAT-inclusive total", () => {
    expect(receiptNetTotal(115, 15)).toBe(100);
    expect(receiptNetTotal(550, 71.74)).toBe(478.26);
    expect(receiptNetTotal(100, 500)).toBe(0);
    expect(receiptNetTotal(Number.NaN, 10)).toBe(0);
  });

  it("selects item and option names with English fallback", () => {
    const item = { name: "Coffee", nameAm: "ቡና", nameOm: "Buna" };
    expect(selectReceiptItemName(item, "en")).toBe("Coffee");
    expect(selectReceiptItemName(item, "am")).toBe("ቡና");
    expect(selectReceiptItemName(item, "om")).toBe("Buna");
    expect(selectReceiptItemName({ name: "Tea" }, "am")).toBe("Tea");

    const option = { optionName: "Large", optionNameAm: "ትልቅ", optionNameOm: "Guddaa" };
    expect(selectReceiptOptionName(option, "en")).toBe("Large");
    expect(selectReceiptOptionName(option, "am")).toBe("ትልቅ");
    expect(selectReceiptOptionName(option, "om")).toBe("Guddaa");
    expect(selectReceiptOptionName({ optionName: "Small" }, "om")).toBe("Small");
  });

  it("restricts paper width to 58 or 80 mm", () => {
    expect(receiptPaperWidth(null)).toBe(80);
    expect(receiptPaperWidth(undefined)).toBe(80);
    expect(receiptPaperWidth({ paperWidth: 58 })).toBe(58);
    expect(receiptPaperWidth({ paperWidth: 80 })).toBe(80);
    expect(
      receiptPaperWidth({ paperWidth: 105 } as unknown as Pick<PrintProfile, "paperWidth">),
    ).toBe(80);
  });

  it("builds a receipt view including branch logo and print profile", () => {
    const order: PublicOrder = {
      id: "order-1",
      orderNumber: "1042",
      publicToken: "tok",
      orderType: "DINE_IN",
      status: "PAID",
      paymentStatus: "PAID",
      customerName: "Selam",
      customerPhone: "+251911000000",
      tableNumber: 4,
      subtotal: 100,
      vat: 15,
      deliveryFee: 0,
      total: 115,
      createdAt: "2026-06-15T10:00:00.000Z",
      branch: {
        id: "b1",
        name: "Bole",
        nameAm: "ቦሌ",
        nameOm: "Boolee",
        tin: "123456",
        logoUrl: "https://example.com/logo.png",
        taxRate: 15,
        printProfile: {
          paperWidth: 58,
          headerText: "Luxury Cafe",
          footerText: "Thanks",
          showLogo: true,
          itemNameLanguage: "am",
        },
        paymentAccounts: [],
      },
      items: [
        {
          id: "i1",
          name: "Coffee",
          nameAm: "ቡና",
          nameOm: "Buna",
          unitPrice: 115,
          quantity: 1,
          subtotal: 115,
        },
      ],
    };
    const view = buildReceiptOrderView(order);
    expect(view.orderNumber).toBe("1042");
    expect(view.branch?.logoUrl).toBe("https://example.com/logo.png");
    expect(view.branch?.printProfile?.paperWidth).toBe(58);
    expect(receiptPaperWidth(view.branch?.printProfile)).toBe(58);
    expect(receiptNetTotal(view.total, view.vat)).toBe(100);
  });
});
