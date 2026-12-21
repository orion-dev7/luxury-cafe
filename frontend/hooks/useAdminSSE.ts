import { useEffect, useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

export interface AdminToastData {
  id: string;
  title: string;
  description: string;
  type: "info" | "success" | "warning";
}

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

// A short two-tone ding-dong chime (A5 -> E6) with attack/release envelope to prevent clicks
const NOTIFICATION_CHIME = "data:audio/wav;base64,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Xf+c/+n/OQCBALcA1ADSALQAfAAzAOP/mP9b/zX/K/8//27/sf8AAE4AkQC/ANMAygCkAGgAHQDO/4f/UP8y/zH/TP+B/8f/FQBgAJ4AxQDRAMAAlABTAAcAuv93/0j/Mv84/1v/lf/d/yoAcQCpAMgAzACzAIIAPgDy/6j/av9B/zP/Qv9r/6n/8v8+AIEAsgDJAMUApQBvACkA3f+W/1//Pf83/03/fP+9/wgAUQCOALgAyAC8AJYAWwAUAMn/h/9V/zz/Pf9a/47/0v8cAGIAmgC9AMUAsgCGAEcA//+3/3n/Tv88/0X/af+h/+f/MAByAKQAvwDAAKYAdAAzAOv/pv9t/0n/P/9P/3j/tP/7/0IAgACsAL8AuQCYAGIAHwDX/5b/Y/9G/0P/W/+J/8j/DwBTAIwAsQC+AK8AiQBPAAsAxf+I/1v/Rf9K/2j/m//c/yIAYwCWALUAugClAHkAPAD4/7T/e/9V/0b/Uv92/63/7/80AHEAnwC2ALQAmQBoACkA5f+k/3D/Uf9K/1z/hf+//wIARQB+AKUAtgCsAIsAVwAWANP/lv9n/0//T/9n/5X/0v8VAFUAiQCqALMAowB9AEUAAwDC/4n/YP9P/1b/dP+m/+X/JwBkAJIArQCvAJgAbQAyAPH/sv99/1v/UP9e/4L/uP/3/zgAcQCaAK0AqACMAF0AIADf/6P/dP9Y/1T/aP+R/8n/CQBIAHwAnwCsAKEAfwBMAA4Azv+W/2z/V/9a/3P/of/b/xsAVgCGAKMAqQCXAHEAOwD8/7//iv9m/1j/Yf+A/7H/7f8rAGQAjgCkAKQAjQBiACkA6/+w/4D/Yv9a/2n/jv/C//7/OwBvAJQApACeAIEAUgAYANv/o/94/2D/Xv90/5z/0/8PAEoAegCZAKMAlgB0AEIABwDL/5f/cf9f/2T/f/+r/+P/IABXAIIAnACfAIwAZgAxAPb/vP+M/2z/Yf9s/4v/u//0/y8AYwCKAJ0AmgCBAFcAIQDm/6//g/9p/2T/dP+Y/8v/BQA+AG4AjwCcAJMAdgBIABAA1/+j/3z/Z/9o/37/pv/b/xUASwB3AJMAmQCLAGkAOQAAAMj/mP92/2j/bv+K/7X/6/8kAFcAfwCUAJUAgQBcACkA8f+7/47/cv9q/3b/lv/E//v/MgBiAIUAlQCQAHcATQAZAOL/rv+G/3D/bf9//6P/0/8KAEAAbACJAJMAiQBrAD8ACgDT/6P/gP9v/3L/if+w/+P/GQBMAHQAjACRAIEAXwAwAPv/xv+Z/3v/cP94/5T/vv/y/ycAVwB7AI0AjAB3AFIAIQDs/7n/kf94/3L/gP+g/83/AQA1AGEAgACNAIYAbQBEABIA3v+u/4r/dv92/4n/rP/b/w8AQQBqAIQAiwB/AGIANgAEAND/pP+E/3b/e/+S/7n/6v8dAE0AcQCGAIgAdwBWACgA9f/E/5v/gP93/4L/nf/H//j/KgBXAHcAhwCDAG4ASQAaAOj/uf+U/37/ev+J/6n/1P8GADcAYAB7AIYAfQBkADwADADb/67/jv99/37/kv+1/+L/FABCAGgAfgCDAHYAWQAvAP7/zv+l/4n/ff+E/5z/wv/w/yEATQBuAIAAgABuAE0AIQDx/8P/nf+G/3//iv+m/8///v8tAFYAcwCAAHsAZQBBABQA5P+4/5f/hP+C/5L/sf/c/wsAOABeAHcAfgB1AFsANAAGANj/r/+R/4P/h/+b/73/6f8YAEMAZQB5AHwAbgBQACcA+f/M/6f/jf+E/4z/pP/J//b/JABMAGsAegB4AGUARQAbAO3/wv+g/4v/hv+T/6//1v8DAC8AVQA=";

export function useAdminSSE(branchId: string | undefined) {
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<AdminToastData | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && !audioRef.current) {
      audioRef.current = new Audio(NOTIFICATION_CHIME);
    }
  }, []);

  const playChime = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch((e) => console.log("Audio blocked:", e));
    }
  }, []);

  const showToast = useCallback(
    (title: string, description: string, type: "info" | "success" | "warning" = "info") => {
      setToast({ id: Date.now().toString(), title, description, type });
      playChime();

      setTimeout(() => {
        setToast(null);
      }, 6000);
    },
    [playChime],
  );

  useEffect(() => {
    if (!branchId) return;

    const token = localStorage.getItem("admin_token") || "";
    if (!token) return;

    const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";
    const url = `${API_BASE_URL}/api/admin/events?branchId=${branchId}`;
    let cancelled = false;
    let retryTimeout: ReturnType<typeof setTimeout>;
    let retryDelay = 1000;
    let reconnectAttempt = 0;
    const MAX_REENTRY_DELAY = 30000;

    const connect = async () => {
      setConnectionStatus("connecting");

      try {
        const response = await fetch(url, {
          headers: { 
            Authorization: `Bearer ${token}`,
            "x-branch-id": branchId
          },
        });

        if (!response.ok || !response.body) {
          if (!cancelled) {
            retryDelay = Math.min(MAX_REENTRY_DELAY, 1000 * Math.pow(2, reconnectAttempt));
            reconnectAttempt += 1;
            setConnectionStatus("disconnected");
            retryTimeout = setTimeout(connect, retryDelay);
          }
          return;
        }

        // Successfully connected — reset backoff
        retryDelay = 1000;
        reconnectAttempt = 0;
        setConnectionStatus("connected");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          for (const event of events) {
            const dataMatch = event.match(/^data:\s*(.+)$/m);
            if (!dataMatch) continue;

            try {
              const data = JSON.parse(dataMatch[1]);

              switch (data.type) {
                case "notification":
                  queryClient.invalidateQueries({ queryKey: ["adminNotifications", branchId] });
                  if (!data.isRead && data.title) {
                    showToast(data.title, data.message || "", "info");
                  }
                  break;
                case "service-request":
                  queryClient.invalidateQueries({ queryKey: ["adminServiceRequests", branchId] });
                  showToast("Service Request", `Table ${data.tableNumber || "?"} requested ${data.requestType === "CALL_WAITER" ? "waiter" : "assistance"}.`, "warning");
                  break;
                case "draft-created":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["adminActiveOrder"] });
                  showToast("New Order Draft", `Customer at Table ${data.tableNumber || "?"} has submitted a new order draft.`, "info");
                  break;
                case "order-confirmed":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  showToast("Order Confirmed", `Order for Table ${data.tableNumber || "?"} is now confirmed.`, "success");
                  break;
                case "order-completed":
                case "order-cancelled":
                case "ORDER_UPDATED":
                case "orders-bulk-cancelled":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["adminActiveOrder"] });
                  queryClient.invalidateQueries({ queryKey: ["adminTables", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["myActiveOrders"] });
                  break;
                case "table-updated":
                  queryClient.invalidateQueries({ queryKey: ["adminTables", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["adminActiveOrder"] });
                  break;
                case "bill-requested":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  showToast("Bill Requested", `Table ${data.tableNumber || "?"} has requested the bill.`, "warning");
                  break;
                case "void-requested":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  showToast("Void Requested", `A waiter requested a void for Table ${data.tableNumber || "?"}.`, "warning");
                  break;
                case "void-approved":
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["adminActiveOrder"] });
                  showToast("Void Approved", `A void request was approved.`, "info");
                  break;
                case "waiter-ping":
                  showToast(`${data.waiterName || "Waiter"} says:`, data.message || "Pinged the cashier.", data.type === "URGENT" ? "warning" : "info");
                  break;
                case "order:assigned":
                  queryClient.invalidateQueries({ queryKey: ["myActiveOrders"] });
                  queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] });
                  queryClient.invalidateQueries({ queryKey: ["adminTables", branchId] });
                  showToast(
                    "New Order Assigned",
                    `Order #${data.orderNumber || ""} (${data.orderType === "WALK_IN" ? "Walk-in" : "Table"}) has been assigned to you.`,
                    "success"
                  );
                  break;
              }
            } catch (err) {
        console.error("SSE parse error", err);
      }
          }
        }
      } catch (err) {
        console.error("SSE Connection Error", err);
        setConnectionStatus("disconnected");
      }

      if (!cancelled) {
        retryDelay = Math.min(MAX_REENTRY_DELAY, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt += 1;
        retryTimeout = setTimeout(connect, retryDelay);
      }
    };

    connect();

    return () => {
      cancelled = true;
      clearTimeout(retryTimeout);
      setConnectionStatus("disconnected");
    };
  }, [branchId, queryClient, showToast]);

  return { toast, setToast, connectionStatus };
}
