import { useEffect, useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useLanguage } from "@/contexts/LanguageContext";
import {
  adminAlertHref,
  extractOrderRef,
  invalidationKeysForEvent,
  sseToastType,
  type SseEventLike,
} from "@/lib/adminSse";
import { pushAdminAlert } from "@/lib/adminAlerts";
import { isAdminAutoPrintEnabled } from "@/lib/adminAutoPrint";
import { playAdminChime } from "@/lib/adminSound";
import { adminApi } from "@/lib/api/admin";
import { resolveApiBaseUrl } from "@/lib/api/client";
import { NOTIFICATION_TYPE_LABELS, labelOf } from "@/lib/labels";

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

const ALL_INVALIDATION_PREFIXES = [
  ["adminNotifications"],
  ["adminNotificationEvents"],
  ["adminNotificationStatus"],
  ["adminOrders"],
  ["adminOrder"],
  ["adminPayments"],
  ["adminDashboard"],
  ["adminReports"],
];

export function useAdminSSE(branchId: string | undefined) {
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const tRef = useRef(t);
  const [toast, setToast] = useState<AdminToastData | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    branchId ? "connecting" : "idle",
  );
  const lastEventIdRef = useRef<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoPrintOrdersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback(
    (
      title: string,
      description: string,
      type: "info" | "success" | "warning" = "info",
      playSound = true,
    ) => {
      setToast({ id: Date.now().toString(), title, description, type });
      if (playSound) playAdminChime();

      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 6000);
    },
    [],
  );

  useEffect(() => {
    if (!branchId) {
      // "All Branches" (owner) has no single SSE stream; idle status.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setConnectionStatus("idle");
      return;
    }

    const API_BASE_URL = resolveApiBaseUrl();
    let cancelled = false;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;
    let reconnectAttempt = 0;
    let controller: AbortController | null = null;
    const MAX_REENTRY_DELAY = 30000;

    const invalidateAll = () => {
      for (const key of ALL_INVALIDATION_PREFIXES) {
        queryClient.invalidateQueries({ queryKey: key });
      }
    };

    const triggerAutoPrint = (orderId: string | undefined) => {
      if (!orderId || typeof window === "undefined") return;
      if (!isAdminAutoPrintEnabled()) return;
      if (autoPrintOrdersRef.current.has(orderId)) return;
      autoPrintOrdersRef.current.add(orderId);

      // Open the window before the async lookup so browsers treat it as part
      // of the live notification (device setting notes pop-ups must be allowed).
      let printWindow: Window | null = null;
      try {
        printWindow = window.open("", "_blank");
        if (printWindow) printWindow.opener = null;
      } catch {
        printWindow = null;
      }

      const origin = window.location.origin;
      void adminApi
        .getOrder(orderId)
        .then((order) => {
          const url = `${origin}/order/${order.publicToken}?print=1`;
          if (printWindow && !printWindow.closed) {
            printWindow.location.replace(url);
          } else {
            window.open(url, "_blank", "noopener,noreferrer");
          }
        })
        .catch((err) => {
          autoPrintOrdersRef.current.delete(orderId);
          try {
            printWindow?.close();
          } catch {
            // ignore close failures
          }
          console.error("Auto-print failed", err);
        });
    };

    const handleEvent = (eventName: string, data: SseEventLike) => {
      const type = String(data.type || eventName || "");

      for (const key of invalidationKeysForEvent(eventName, data)) {
        queryClient.invalidateQueries({ queryKey: key });
      }

      if (type === "notification") {
        const notificationType = String(data.notificationType || "");
        const isLive = !data.replay && !data.replayed && !data.isRead;
        if (!isLive) return;

        const ref = extractOrderRef(data);
        const knownLabel = NOTIFICATION_TYPE_LABELS[notificationType];
        const title = knownLabel
          ? tRef.current(...labelOf(NOTIFICATION_TYPE_LABELS, notificationType))
          : String(data.title || "");
        const message = String(data.message || "");
        if (!title) return;

        pushAdminAlert({
          id:
            typeof data.id === "string" && data.id ? data.id : undefined,
          type: notificationType || "SYSTEM",
          title,
          message,
          orderId: ref.orderId,
          orderNumber: ref.orderNumber,
          href: adminAlertHref(data),
        });
        showToast(title, message, sseToastType(notificationType));
        if (notificationType === "ORDER_PAID") {
          triggerAutoPrint(ref.orderId);
        }
        return;
      }

      if (type === "order-paid" && !data.replay && !data.replayed) {
        const ref = extractOrderRef(data);
        const orderNumber = ref.orderNumber || "";
        const tr = tRef.current;
        showToast(
          `${tr("Order", "ትዕዛዝ", "Ajaja")} #${orderNumber} ${tr("paid", "ተከፍሏል", "kaffalameera")}`,
          tr(
            "A payment was verified and the order is ready for the kitchen.",
            "ክፍያ ተረጋግጧል እና ትዕዛዙ ለኩሽና ዝግጁ ነው።",
            "Kaffaltiin mirkaneeffameera, ajajnis kushinaadhaaf qophaa'eera.",
          ),
          "success",
        );
        triggerAutoPrint(ref.orderId);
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
      const data = parsed as SseEventLike;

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
          credentials: "include",
          headers: {
            "x-branch-id": branchId,
            "Content-Type": "application/json",
          },
          body: "{}",
          signal: controller.signal,
        });
        if (ticketResponse.status === 401 && typeof window !== "undefined") {
          // Full navigation clears client state after the session expires;
          // this hook runs outside the Next.js router context.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = "/admin/login";
          return;
        }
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
          credentials: "include",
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
