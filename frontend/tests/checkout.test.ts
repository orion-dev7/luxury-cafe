import { describe, expect, it } from "vitest";
import type { Food } from "@/types";
import {
  analyzeCartAgainstMenu,
  calculateLocalQuote,
  firstInvalidCheckoutField,
  formatPhoneInput,
  isValidPhone,
  isValidTableNumber,
  mapCheckoutServerError,
  resolveQuoteGateError,
  validateCheckout,
  type CheckoutValidationInput,
} from "@/lib/checkout";

const validInput: CheckoutValidationInput = {
  customerName: "Hana Bekele",
  customerPhone: "0911 234 567",
  orderType: "PICKUP",
  tableNumber: "",
  deliveryEnabled: true,
  zoneNames: ["Bole"],
  deliveryZoneName: "",
  deliveryLine1: "",
  itemCount: 2,
};

const food = (overrides: Partial<Food> = {}): Food =>
  ({
    id: "food-1",
    branchId: "b1",
    categoryId: "c1",
    name: "Doro Wat",
    price: 300,
    imageUrls: [],
    isAvailable: true,
    isPopular: true,
    isChefRecommended: false,
    isNewItem: false,
    isVegetarian: false,
    isVegan: false,
    isHalal: true,
    isSpicy: false,
    containsNuts: false,
    isGlutenFree: false,
    ...overrides,
  }) as Food;

describe("phone input mask", () => {
  it("formats local, international and bare mobile numbers", () => {
    expect(formatPhoneInput("0911234567")).toBe("0911 234 567");
    expect(formatPhoneInput("+251911234567")).toBe("+251 911 234 567");
    expect(formatPhoneInput("251911234567")).toBe("+251 911 234 567");
    expect(formatPhoneInput("911234567")).toBe("0911 234 567");
    expect(formatPhoneInput("+251 911 234 567 999")).toBe(
      "+251 911 234 567",
    );
    expect(formatPhoneInput("abc")).toBe("");
    expect(formatPhoneInput("+")).toBe("+");
  });

  it("validates the Ethiopian mobile shapes accepted by the backend", () => {
    expect(isValidPhone("0911234567")).toBe(true);
    expect(isValidPhone("0711234567")).toBe(true);
    expect(isValidPhone("+251 911 234 567")).toBe(true);
    expect(isValidPhone("251911234567")).toBe(true);
    expect(isValidPhone("911234567")).toBe(true);
    expect(isValidPhone("091123456")).toBe(false);
    expect(isValidPhone("0811234567")).toBe(false);
    expect(isValidPhone("")).toBe(false);
    expect(isValidPhone("not a phone")).toBe(false);
  });

  it("validates positive whole table numbers", () => {
    expect(isValidTableNumber("7")).toBe(true);
    expect(isValidTableNumber(" 12 ")).toBe(true);
    expect(isValidTableNumber("0")).toBe(false);
    expect(isValidTableNumber("1.5")).toBe(false);
    expect(isValidTableNumber("abc")).toBe(false);
  });
});

describe("validateCheckout", () => {
  it("accepts a valid pickup order", () => {
    expect(validateCheckout(validInput)).toEqual({});
  });

  it("returns inline errors for name, phone and empty cart", () => {
    const errors = validateCheckout({
      ...validInput,
      customerName: " ",
      customerPhone: "123",
      itemCount: 0,
    });
    expect(errors).toEqual({
      customerName: "nameRequired",
      customerPhone: "phoneInvalid",
      items: "itemsEmpty",
    });
    expect(firstInvalidCheckoutField(errors)).toBe("customerName");

    const shortName = validateCheckout({
      ...validInput,
      customerName: "A",
      customerPhone: "",
    });
    expect(shortName.customerName).toBe("nameTooShort");
    expect(shortName.customerPhone).toBe("phoneRequired");
  });

  it("requires a table number or QR token for dine-in", () => {
    expect(
      validateCheckout({ ...validInput, orderType: "DINE_IN" }).tableNumber,
    ).toBe("tableRequired");
    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "abc",
      }).tableNumber,
    ).toBe("tableInvalid");
    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "4",
      }),
    ).toEqual({});
    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "",
        hasTableToken: true,
      }),
    ).toEqual({});
  });

  it("makes phone optional only for QR dine-in orders", () => {
    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "",
        hasTableToken: true,
        customerPhone: "",
      }),
    ).toEqual({});

    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "",
        hasTableToken: true,
        customerPhone: "123",
      }).customerPhone,
    ).toBe("phoneInvalid");

    expect(
      validateCheckout({
        ...validInput,
        orderType: "DINE_IN",
        tableNumber: "7",
        customerPhone: "",
      }).customerPhone,
    ).toBe("phoneRequired");

    expect(
      validateCheckout({
        ...validInput,
        orderType: "PICKUP",
        customerPhone: "",
      }).customerPhone,
    ).toBe("phoneRequired");
  });

  it("validates delivery availability, zone and address", () => {
    expect(
      validateCheckout({
        ...validInput,
        orderType: "DELIVERY",
        deliveryEnabled: false,
      }).orderType,
    ).toBe("deliveryDisabled");

    const missing = validateCheckout({
      ...validInput,
      orderType: "DELIVERY",
      deliveryZoneName: "Unknown",
      deliveryLine1: "",
    });
    expect(missing.deliveryZoneName).toBe("zoneRequired");
    expect(missing.deliveryLine1).toBe("addressRequired");

    const tooShort = validateCheckout({
      ...validInput,
      orderType: "DELIVERY",
      deliveryZoneName: "Bole",
      deliveryLine1: "abc",
    });
    expect(tooShort.deliveryLine1).toBe("addressTooShort");

    expect(
      validateCheckout({
        ...validInput,
        orderType: "DELIVERY",
        deliveryZoneName: "Bole",
        deliveryLine1: "Bole Road, Building 4",
      }),
    ).toEqual({});
  });
});

describe("calculateLocalQuote", () => {
  it("matches VAT-inclusive pricing with a delivery fee", () => {
    expect(
      calculateLocalQuote({
        subtotal: 115,
        itemCount: 2,
        taxRate: 15,
      }),
    ).toEqual({
      subtotal: 115,
      vat: 15,
      net: 100,
      deliveryFee: 0,
      total: 115,
      zoneName: undefined,
      taxRate: 15,
      itemCount: 2,
    });

    expect(
      calculateLocalQuote({
        subtotal: 300,
        itemCount: 3,
        deliveryFee: 40,
        zoneName: " Bole ",
        taxRate: 15,
      }),
    ).toMatchObject({
      subtotal: 300,
      deliveryFee: 40,
      total: 340,
      vat: 44.35,
      net: 295.65,
      zoneName: "Bole",
      taxRate: 15,
      itemCount: 3,
    });
  });

  it("defaults the tax rate and ignores invalid fees", () => {
    const quote = calculateLocalQuote({
      subtotal: 100,
      itemCount: 1,
      deliveryFee: Number.NaN,
    });
    expect(quote.taxRate).toBe(15);
    expect(quote.deliveryFee).toBe(0);
    expect(quote.total).toBe(100);
    expect(quote.vat).toBe(13.04);
  });
});

describe("mapCheckoutServerError", () => {
  it("maps pricing error codes to fields", () => {
    expect(mapCheckoutServerError({ code: "FOOD_SOLD_OUT" })).toEqual({
      field: "items",
      code: "itemsChanged",
    });
    expect(mapCheckoutServerError({ code: "MIN_ORDER" })).toEqual({
      field: "items",
      code: "minOrder",
    });
    expect(mapCheckoutServerError({ code: "INVALID_ZONE" })).toEqual({
      field: "deliveryZoneName",
      code: "zoneRequired",
    });
    expect(
      mapCheckoutServerError({ code: "OPTION_REQUIRED", message: "irrelevant" }),
    ).toEqual({ field: "items", code: "itemsChanged" });
  });

  it("falls back to readable message matching", () => {
    expect(
      mapCheckoutServerError({ message: "This branch is not accepting orders right now" }),
    ).toEqual({ field: null, code: "branchClosed" });
    expect(
      mapCheckoutServerError({ message: "A delivery address is required" }),
    ).toEqual({ field: "deliveryLine1", code: "addressRequired" });
    expect(
      mapCheckoutServerError({ message: "A valid phone number is required" }),
    ).toEqual({ field: "customerPhone", code: "phoneInvalid" });
    expect(mapCheckoutServerError({ message: "Server exploded" })).toEqual({
      field: null,
      code: "serverGeneric",
    });
  });
});

describe("resolveQuoteGateError", () => {
  it("blocks order submission while the quote is pending or refetching", () => {
    expect(resolveQuoteGateError(true, null)).toBe("quotePending");
    expect(resolveQuoteGateError(true, "quoteError")).toBe("quotePending");
  });

  it("passes through quote errors once loading has settled", () => {
    expect(resolveQuoteGateError(false, "quoteError")).toBe("quoteError");
    expect(resolveQuoteGateError(false, "itemsChanged")).toBe("itemsChanged");
  });

  it("allows submission only with a fresh quote and no error", () => {
    expect(resolveQuoteGateError(false, null)).toBeNull();
  });
});

describe("analyzeCartAgainstMenu", () => {
  const line = (overrides: Record<string, unknown> = {}) => ({
    id: "line-1",
    food: food(),
    quantity: 1,
    unitPrice: 300,
    selectedOptions: [],
    ...overrides,
  });

  it("is quiet when the cart matches the live menu", () => {
    expect(analyzeCartAgainstMenu([line()], [food()])).toEqual([]);
  });

  it("flags sold-out or missing dishes as unavailable", () => {
    expect(
      analyzeCartAgainstMenu([line()], [food({ isSoldOut: true })]),
    ).toEqual([
      {
        kind: "unavailable",
        lineId: "line-1",
        name: "Doro Wat",
        nameAm: undefined,
        nameOm: undefined,
      },
    ]);
    expect(analyzeCartAgainstMenu([line()], [])[0]?.kind).toBe("unavailable");
  });

  it("flags price changes and invalid option selections", () => {
    const changed = analyzeCartAgainstMenu([line()], [food({ price: 350 })]);
    expect(changed[0]).toMatchObject({
      kind: "price_changed",
      previousUnitPrice: 300,
      currentUnitPrice: 350,
    });

    const optionFood = food({
      price: 300,
      optionGroups: [
        {
          id: "g1",
          name: "Size",
          required: true,
          maxSelections: 1,
          options: [
            { id: "small", name: "Small", priceDelta: 0 },
            { id: "large", name: "Large", priceDelta: 50 },
          ],
        },
      ],
    });
    expect(
      analyzeCartAgainstMenu(
        [line({ selectedOptions: [{ optionId: "missing" }] })],
        [optionFood],
      )[0]?.kind,
    ).toBe("options_changed");

    expect(
      analyzeCartAgainstMenu(
        [
          line({
            selectedOptions: [{ optionId: "large" }],
            unitPrice: 350,
          }),
        ],
        [optionFood],
      ),
    ).toEqual([]);
  });
});
