import { describe, it, expect } from "vitest";
import { normalizePublicOrder, type RawPublicOrder } from "@/lib/order";

describe("normalizePublicOrder — Phase 19/20 public order shape defensiveness", () => {
  it("falls back gracefully when raw has minimal id + items", () => {
    const raw = {
      _id: "6520eeda6a6a2a8f0b0b0b01",
      items: [],
      status: "DRAFT",
      subtotal: 250,
      tax: 25,
      total: 275,
    };
    const order = normalizePublicOrder(raw as RawPublicOrder);
    expect(order.id).toBe("6520eeda6a6a2a8f0b0b0b01");
    expect(order.subtotal).toBe(250);
    expect(order.total).toBe(275);
    expect(order.items).toEqual([]);
  });

  it("handles cursor-populated items (foodId object) — Phase 19 backend MVP shape", () => {
    const raw2 = {
      _id: "5eeb0b2a0000000000000002",
      items: [
        {
          foodId: { title: "Keyed Mesir Wat", price: 190 },
          quantity: 2,
          unitPrice: 190,
        },
      ],
      subtotal: 380,
      tax: 0,
      total: 380,
    };
    const order = normalizePublicOrder(raw2 as RawPublicOrder);
    expect(order.items[0].name).toBe("Keyed Mesir Wat");
    expect(order.items[0].quantity).toBe(2);
    expect(order.items[0].price).toBe(190);
    expect(order.subtotal).toBe(380);
  });

  it("defends against null/undefined raw — never throws (customer SSR safety)", () => {
    expect(() => normalizePublicOrder(null as unknown as RawPublicOrder)).not.toThrow();
    expect(() => normalizePublicOrder(undefined as unknown as RawPublicOrder)).not.toThrow();
    const safe = normalizePublicOrder(undefined as unknown as RawPublicOrder);
    expect(safe.items).toEqual([]);
    expect(safe.status).toBeTruthy();
  });
});
