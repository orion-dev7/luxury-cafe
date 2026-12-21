"use client";

import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import type { Food, Category } from "@/types";

interface MenuPrintSheetProps {
  foods: Food[];
  categories: Category[];
}

export default function MenuPrintSheet({ foods, categories }: MenuPrintSheetProps) {
  const { selectedBranch } = useBranch();
  const { data: settings } = useQuery({
    queryKey: ["adminSettings"],
    queryFn: () => adminApi.getSettings(),
  });

  const restaurantName = settings?.name || selectedBranch?.name || "Our Menu";
  const restaurantNameAm = settings?.nameAm || "";
  const branchName = selectedBranch?.name;
  const address = settings?.address || selectedBranch?.address || "";
  const phone = settings?.phone || selectedBranch?.phone || "";

  const availableFoods = foods.filter((f) => f.isAvailable);

  const grouped = categories
    .filter((c) => c.isActive)
    .slice()
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
    .map((category) => ({
      category,
      items: availableFoods.filter((f) => f.categoryId === category.id),
    }))
    .concat(
      availableFoods.filter(
        (f) => !categories.some((c) => c.id === f.categoryId),
      ).length > 0
        ? [
            {
              category: { id: "__other__", name: "Other", nameAm: undefined } as Category,
              items: availableFoods.filter(
                (f) => !categories.some((c) => c.id === f.categoryId),
              ),
            },
          ]
        : [],
    )
    .filter((group) => group.items.length > 0);

  const formatPrice = (price: number) =>
    `${price.toLocaleString(undefined, {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })} ETB`;

  return (
    <div
      id="menu-print-sheet"
      className="menu-print-sheet"
      style={{
        position: "fixed",
        top: 0,
        left: -20000,
        width: "210mm",
        minHeight: "297mm",
        background: "#ffffff",
        fontFamily: "var(--font-sans), system-ui, sans-serif",
        color: "#1c1b1b",
        padding: "14mm 12mm",
        boxSizing: "border-box",
      }}
    >
      {/* Brand header */}
      <div style={{ textAlign: "center", paddingBottom: "6mm", borderBottom: "2px solid #1e3a8a" }}>
        <div
          style={{
            fontSize: "22pt",
            fontWeight: 800,
            color: "#1e3a8a",
            letterSpacing: "0.02em",
          }}
        >
          {restaurantName}
        </div>
        {restaurantNameAm && (
          <div style={{ fontSize: "13pt", fontWeight: 600, color: "#6b7280", marginTop: "1mm" }}>
            {restaurantNameAm}
          </div>
        )}
        <div style={{ fontSize: "10pt", color: "#6b7280", marginTop: "1.5mm" }}>
          {[branchName, address, phone].filter(Boolean).join("  ·  ")}
        </div>
      </div>

      {/* Category sections */}
      <div>
        {grouped.map(({ category, items }) => (
          <div key={category.id} style={{ marginTop: "7mm", pageBreakInside: "avoid" }}>
            <div
              style={{
                fontSize: "13pt",
                fontWeight: 800,
                color: "#1e3a8a",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                marginBottom: "3mm",
              }}
            >
              {category.name}
              {category.nameAm && (
                <span style={{ color: "#9ca3af", marginLeft: "3mm", textTransform: "none" }}>
                  {category.nameAm}
                </span>
              )}
            </div>

            <div>
              {items.map((food) => (
                <div
                  key={food.id}
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: "4mm",
                    padding: "1.6mm 0",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: "2mm" }}>
                      <span
                        style={{
                          fontSize: "11.5pt",
                          fontWeight: 700,
                          color: "#1c1b1b",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {food.name}
                      </span>
                      {food.nameAm && (
                        <span
                          style={{
                            fontSize: "9pt",
                            fontWeight: 500,
                            color: "#9ca3af",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {food.nameAm}
                        </span>
                      )}
                      <span
                        style={{
                          flex: 1,
                          borderBottom: "1.5px dotted #d7c2b9",
                          minWidth: "6mm",
                        }}
                      />
                    </div>
                    {food.description && (
                      <div style={{ fontSize: "8.5pt", color: "#6b7280", marginTop: "0.6mm" }}>
                        {food.description}
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: "11.5pt", fontWeight: 800, color: "#1e3a8a", whiteSpace: "nowrap" }}>
                    {formatPrice(food.price)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div
        style={{
          marginTop: "10mm",
          paddingTop: "4mm",
          borderTop: "1px solid #ebebeb",
          textAlign: "center",
          fontSize: "9pt",
          color: "#9ca3af",
        }}
      >
        Thank you for dining with us · Eniyan lenmeset, ameseginalehu
        <div style={{ fontSize: "8pt", marginTop: "1mm" }}>
          Menu generated on {new Date().toLocaleDateString()}
        </div>
      </div>
    </div>
  );
}