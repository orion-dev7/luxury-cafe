import { useEffect, useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

export interface AdminToastData {
  id: string;
  title: string;
  description: string;
  type: "info" | "success" | "warning";
}

export type ConnectionStatus =
  | "connecting"
  | "connected"
  | "disconnected"
  | "idle";

interface SseEventData {
  type?: string;
  replay?: boolean;
  replayed?: boolean;
  isRead?: boolean;
  title?: string;
  message?: string;
  notificationType?: string;
  orderNumber?: string;
  [key: string]: unknown;
}

// A short two-tone ding-dong chime (A5 -> E6) with attack/release envelope to prevent clicks
const NOTIFICATION_CHIME =
  "data:audio/wav;base64,UklGRmJPAABXQVZFZm10IBAAAAABAAEAIlYAAESsAAACABAAZGF0YT5PAAAAABkAYgDSAFkB5gFlAsEC5wLJAl8CpQGiAGP/+/2E/Bv74Pnx+Gn4Xfjb+OX5dvt8/dz/cAIOBYkHsQlZC1wMnQwMDKUKdAiTBSoCbP6V+uX2nfP68DDvau6/7jbwxfJL9pn6bv9/BHoJCg7fEbMUTRaGFk4VrhLDDsQJ+gO+/XP3gvFO7DTogOVp5Azlbed6+LwcPe4/kcGpA1TFOQZ8x01IHggrR7iGksVNw4RBlj9l/Rd7DLlkt/h22faR9uB3uvjOusB9Ln9xweLEWQaviEYJxQqdColKEEjChzsEnAIPP0B8nXnSN4U11bSZ9By0XLVNNxW5U7wcfwACTAVPCBrKSEw5zN2NLYxySsBI+IXFgto/bDvzeKS17vO4Mhqxo3HQ8xO1DbfVuzh+vAJkhjZJeowCzmuPX4+Xzt4NC0qGB0DDt39pu1k3hHRicaAv3G8mr31wjnM29ga6Aj5lwp+G6IqEjcJQPlEmEXdQQc6li5EIPgPt/6X7ajd6s82xTW+VbvBvGDC1MuE2KTnPvhKCbUZeiiuNJA9kkJpQwlArDjJLREgYRC3/xzvmt8p0p7HoMCcvcC+9sPqzAjZjeeQ9w4IARhpJmEyKzs9QElBQD5VN/os1h+/EKYAjfB24VLU8cn4wtO/s8CHxf7NkNmA5+/25AZhFm0kKTDbOPo9Nj9/PAI2KiyWHxERhQHs8T7jZtYvzD3F+8GbwhDHEc8b2nznW/bLBdQUhiIGLp82yDsyPcg6tDRZK08fWBFWAjjz8eRl2FrOcMcTxHfEksgi0Knaf+fU9cIEWhOzIPcrdTSmOTo7GjlqM4cqAh+WERkDdPSS5lDacNCRyRzGR8YOyjDRO9uK51n1yQPyEfMe/CleMpU3UDl1NyQytSmxHskRzgOf9SDoJ9x00qDLFsgNyILLPdLP253n6fTeApsQRh0UKFkwlDVzN9k15DDkKFse9BF3BLv2nOnt3WbUn80CysfJ8MxH02TctueE9AECVQ+rGz4mZi6jM6I1RzSoLxIoAR4XEhMFx/cH66DfRtaNz+DLd8tWzk7U/NzV5yn0MQEeDiEaeSSELMEx3jO9MnEuQiejHTESpAXF+GLsQeEU2GvRsM0bzbbPUtWV3frn1/NvAPcMqBjGIrIq7S8nMjwxQC1yJkIdRBIpBrX5re3S4tLZOtNyz7bODtFU1jDeJOiO87n/3ws/FyQh8CgoLnswxS8TLKMl3RxQEqUGl/ro7lPkf9v51CfRRdBf0lLXy95T6E/zDv/VCuYVkh8+J3Is2y5VLusq1SR2HFUSFgdt+xXwxOUd3anW0NLL0arTTdhn34foF/Nv/tgJnBQPHpslySpHLe8sySkIJAwcVBJ+Bzf8NPEm56veTNhr1EbT7tRF2QTgvujn8tr96AhgE5scByQtKb4rkSurKD4joBtNEtwH9fxF8nnoK+Dg2frVuNQq1jnaoeD66L7yT/0FCDISNhuBIp8nQCo7KpMndCIyG0ESMwio/Urzvumc4Wbbftcg1mDXKts+4TnpnPLO/C0HEhHfGQkhHSbNKO4ogCatIcIaMBKBCFD+QfT16gDj39z12H7Xj9gX3NrhfOmA8lf8YQb/D5YYnh+oJGQnqSdzJeggURoaEscI7v4t9R/sVuRM3mHa09i42QDdduLB6Wvy6PugBfgOWhdBHj8jBiZsJmskJCDfGQASBgmC/w32Pe2f5azfwtse2tna5t0S4wnqW/KC++oE/Q0qFvAc4iGzJDclZyNjH2sZ4RE+CQ0A4vZO7tvmAOEY3WHb9NvI3q3jVOpR8iP7PQQODQcVqxuQIGkjCSRpIqQe9xi/EXAJkACs91TvDOhI4mPemtwJ3abfR+Sh6kvyzPqbAykM8BNyGkkfKSLkIn... (chime truncated)";

export function useAdminSSE(branchId: string | undefined) {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<AdminToastData | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    branchId ? "connecting" : "idle",
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastEventIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && !audioRef.current) {
      audioRef.current = new Audio(NOTIFICATION_CHIME);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const playChime = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch((e) => console.log("Audio blocked:", e));
    }
  }, []);

  const showToast = useCallback(
    (
      title: string,
      description: string,
      type: "info" | "success" | "warning" = "info",
    ) => {
      setToast({ id: Date.now().toString(), title, description, type });
      playChime();

      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 6000);
    },
    [playChime],
  );

  useEffect(() => {
    if (!branchId) {
      // "All Branches" (owner) has no single SSE stream; idle status.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConnectionStatus("idle");
      return;
    }

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("admin_token") || ""
        : "";
    if (!token) {
      setConnectionStatus("idle");
      return;
    }

    const API_BASE_URL =
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
    let cancelled = false;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;
    let reconnectAttempt = 0;
    let controller: AbortController | null = null;
    const MAX_REENTRY_DELAY = 30000;

    const invalidateAll = () => {
      for (const key of [
        ["adminNotifications"],
        ["adminNotificationEvents"],
        ["adminNotificationStatus"],
        ["adminOrders"],
        ["adminOrder"],
        ["adminPayments"],
        ["adminDashboard"],
        ["adminReports"],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    };

    const refreshOrderQueries = () => {
      for (const key of [
        ["adminOrders"],
        ["adminOrder"],
        ["adminPayments"],
        ["adminDashboard"],
        ["adminReports"],
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    };

    const handleNotification = (data: SseEventData) => {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
      queryClient.invalidateQueries({ queryKey: ["adminNotificationEvents"] });

      const notificationType = String(data.notificationType || "");
      const orderTypes = new Set([
        "ORDER_PAID",
        "ORDER_PREPARING",
        "ORDER_READY",
        "ORDER_OUT_FOR_DELIVERY",
        "ORDER_DELIVERED",
        "ORDER_CANCELLED",
      ]);
      if (notificationType.startsWith("PAYMENT_") || orderTypes.has(notificationType)) {
        refreshOrderQueries();
      }

      if (!data.replay && !data.isRead && data.title) {
        const toastType: "info" | "success" | "warning" =
          notificationType === "PAYMENT_NEEDS_REVIEW" ||
          notificationType === "PAYMENT_FAILED" ||
          notificationType === "ORDER_CANCELLED"
            ? "warning"
            : notificationType === "ORDER_PAID" ||
                notificationType === "ORDER_DELIVERED"
              ? "success"
              : "info";
        showToast(String(data.title), String(data.message || ""), toastType);
      }
    };

    const handleEvent = (eventName: string, data: SseEventData) => {
      const type = String(data.type || eventName || "");
      switch (type) {
        case "notification":
          handleNotification(data);
          break;
        case "order-paid":
          refreshOrderQueries();
          if (!data.replay) {
            showToast(
              `Order #${data.orderNumber || ""} paid`,
              "A payment has been verified and the order is ready for the kitchen.",
              "success",
            );
          }
          break;
        case "order-updated":
        case "payment-needs-review":
        case "payment-failed":
        case "order-refunded":
          refreshOrderQueries();
          queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
          queryClient.invalidateQueries({ queryKey: ["adminNotificationEvents"] });
          break;
        default:
          break;
      }
    };

    const parseBlock = (rawBlock: string) => {
      let eventName = "";
      const dataLines: string[] = [];
      for (const line of rawBlock.split(/\r?\n/)) {
        if (!line || line.startsWith(":")) continue;
        const separator = line.indexOf(":");
        const field = separator === -1 ? line : line.slice(0, separator);
        const value =
          separator === -1 ? "" : line.slice(separator + 1).replace(/^ /, "");
        if (field === "event") eventName = value;
        else if (field === "data") dataLines.push(value);
        else if (field === "id" && value) lastEventIdRef.current = value;
      }
      if (dataLines.length === 0) return;

      let parsed: unknown;
      try {
        parsed = JSON.parse(dataLines.join("\n"));
      } catch (err) {
        console.error("SSE parse error", err);
        return;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      const data = parsed as SseEventData;

      if (eventName === "connected" || data.type === "connected") {
        setConnectionStatus("connected");
        if (data.replayed) invalidateAll();
        return;
      }

      handleEvent(eventName, data);
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      setConnectionStatus("disconnected");
      const delay = Math.min(
        MAX_REENTRY_DELAY,
        1000 * Math.pow(2, reconnectAttempt),
      );
      reconnectAttempt = Math.min(reconnectAttempt + 1, 10);
      retryTimeout = setTimeout(() => {
        void connect();
      }, delay);
    };

    const connect = async () => {
      if (cancelled) return;
      setConnectionStatus("connecting");

      controller = new AbortController();
      try {
        const ticketResponse = await fetch(`${API_BASE_URL}/api/admin/sse-ticket`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "x-branch-id": branchId,
            "Content-Type": "application/json",
          },
          body: "{}",
          signal: controller.signal,
        });
        const ticketBody = await ticketResponse.json().catch(() => null);
        const ticket = ticketBody?.data?.ticket;
        if (!ticketResponse.ok || typeof ticket !== "string" || !ticket) {
          throw new Error(ticketBody?.message || "Could not obtain live updates ticket");
        }

        const url = new URL(`${API_BASE_URL}/api/admin/events`);
        url.searchParams.set("ticket", ticket);
        const headers: Record<string, string> = {};
        if (lastEventIdRef.current) {
          url.searchParams.set("lastEventId", lastEventIdRef.current);
          headers["Last-Event-ID"] = lastEventIdRef.current;
        }

        const response = await fetch(url.toString(), {
          headers,
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Live updates failed (HTTP ${response.status})`);
        }

        // Connected: reset backoff, mark connected and refetch so nothing
        // missed during a network drop is lost.
        reconnectAttempt = 0;
        setConnectionStatus("connected");
        invalidateAll();

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || "";

          for (const block of blocks) {
            if (!cancelled) parseBlock(block);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("SSE Connection Error", err);
        }
      }

      if (!cancelled) {
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (retryTimeout) clearTimeout(retryTimeout);
      controller?.abort();
      setConnectionStatus("disconnected");
    };
  }, [branchId, queryClient, showToast]);

  // When the branch selection is cleared, present the idle status.
  useEffect(() => {
    if (!branchId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConnectionStatus("idle");
    }
  }, [branchId]);

  return { toast, setToast, connectionStatus };
}
