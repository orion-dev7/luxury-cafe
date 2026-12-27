import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHECKOUT_MEMORY_STORAGE_KEY,
  clearCheckoutMemory,
  filterCheckoutMemoryZones,
  loadCheckoutMemory,
  normalizeCheckoutMemory,
  saveCheckoutMemory,
} from "@/lib/checkoutMemory";

function installStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal("window", { localStorage });
  return localStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("checkoutMemory", () => {
  it("normalises and clips remembered customer details", () => {
    expect(
      normalizeCheckoutMemory({
        customerName: "  Hana Bekele  ",
        customerPhone: " 0911 234 567 ",
        deliveryZoneName: " Bole ",
        deliveryLine1: " Bole Road, Building 4 ",
        deliveryLandmark: " Near Atlas ",
        ignored: "yes",
      }),
    ).toEqual({
      customerName: "Hana Bekele",
      customerPhone: "0911 234 567",
      deliveryZoneName: "Bole",
      deliveryLine1: "Bole Road, Building 4",
      deliveryLandmark: "Near Atlas",
    });

    expect(normalizeCheckoutMemory(null)).toBeNull();
    expect(normalizeCheckoutMemory({ customerName: " ", deliveryLine1: 4 })).toBeNull();
    const clipped = normalizeCheckoutMemory({ customerName: "a".repeat(200) });
    expect(clipped?.customerName).toHaveLength(120);
  });

  it("drops a saved delivery zone that the active branch does not offer", () => {
    const memory = {
      customerName: "Hana",
      customerPhone: "0911 234 567",
      deliveryZoneName: "Old Zone",
      deliveryLine1: "Bole Road",
      deliveryLandmark: "Near Atlas",
    };
    expect(filterCheckoutMemoryZones(memory, ["Bole", "Old Zone"])).toEqual(
      memory,
    );
    expect(filterCheckoutMemoryZones(memory, ["Bole"])).toEqual({
      ...memory,
      deliveryZoneName: "",
    });
    expect(filterCheckoutMemoryZones(null, ["Bole"])).toBeNull();
  });

  it("saves, loads and clears details safely", () => {
    const storage = installStorage();
    expect(loadCheckoutMemory()).toBeNull();

    saveCheckoutMemory({
      customerName: " Hana Bekele ",
      customerPhone: "0911 234 567",
      deliveryZoneName: "Bole",
      deliveryLine1: "Bole Road, Building 4",
      deliveryLandmark: "Near Atlas",
    });
    expect(storage.getItem(CHECKOUT_MEMORY_STORAGE_KEY)).toContain("Hana Bekele");
    expect(loadCheckoutMemory()).toEqual({
      customerName: "Hana Bekele",
      customerPhone: "0911 234 567",
      deliveryZoneName: "Bole",
      deliveryLine1: "Bole Road, Building 4",
      deliveryLandmark: "Near Atlas",
    });

    clearCheckoutMemory();
    expect(loadCheckoutMemory()).toBeNull();
  });

  it("ignores corrupt storage and tolerates storage failures", () => {
    installStorage({ [CHECKOUT_MEMORY_STORAGE_KEY]: "{not json" });
    expect(loadCheckoutMemory()).toBeNull();

    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("quota");
        },
        removeItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadCheckoutMemory()).toBeNull();
    expect(
      saveCheckoutMemory({ customerName: "Hana", customerPhone: "0911 234 567" }),
    ).toEqual({
      customerName: "Hana",
      customerPhone: "0911 234 567",
      deliveryZoneName: "",
      deliveryLine1: "",
      deliveryLandmark: "",
    });
    expect(() => clearCheckoutMemory()).not.toThrow();

    vi.unstubAllGlobals();
    expect(loadCheckoutMemory()).toBeNull();
    expect(saveCheckoutMemory({ customerName: "Hana" })).toBeNull();
  });
});
