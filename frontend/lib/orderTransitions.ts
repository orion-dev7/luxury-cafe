import type { AdminOrder, OrderStatus } from "@/types";
import type { LocalizedLabel } from "@/lib/labels";

export interface TransitionAction {
  status: OrderStatus;
  label: LocalizedLabel;
  primary?: boolean;
}

/** Ordered next-status actions available from the order board or drawer. */
export function nextOrderActions(
  order: Pick<AdminOrder, "status" | "orderType">,
): TransitionAction[] {
  switch (order.status) {
    case "PAID":
      return [
        {
          status: "PREPARING",
          label: ["Start Preparing", "ማዘጋጀት ጀምር", "Qopheessuu Jalqabi"],
          primary: true,
        },
      ];
    case "PREPARING":
      return [
        {
          status: "READY",
          label: [
            "Mark Ready",
            "ዝግጁ ብለህ ምልክት አድርግ",
            "Qophaa'e Jedhii Mallattoo Godhi",
          ],
          primary: true,
        },
      ];
    case "READY":
      return order.orderType === "DELIVERY"
        ? [
            {
              status: "OUT_FOR_DELIVERY",
              label: [
                "Out for Delivery",
                "በማድረስ ላይ",
                "Gara Keessanii Deemaa Jira",
              ],
              primary: true,
            },
          ]
        : [
            {
              status: "COMPLETED",
              label: [
                "Mark Completed",
                "ተጠናቅቋል ብለህ ምልክት አድርግ",
                "Xumurame Jedhii Mallattoo Godhi",
              ],
              primary: true,
            },
          ];
    case "OUT_FOR_DELIVERY":
      return [
        {
          status: "COMPLETED",
          label: [
            "Mark Delivered",
            "ተደርሷል ብለህ ምልክት አድርግ",
            "Ga'e Jedhii Mallattoo Godhi",
          ],
          primary: true,
        },
      ];
    default:
      return [];
  }
}
