import { QueryClient } from "@tanstack/react-query";

interface OrderLike {
  id: string;
  status?: string;
  billRequested?: boolean;
}

type OrderPatcher = (order: OrderLike) => OrderLike;

function patchOrderList(list: unknown, orderId: string, patch: OrderPatcher): unknown {
  if (!Array.isArray(list)) return list;
  return list.map((entry) => {
    if (!entry || typeof entry !== "object" || (entry as OrderLike).id !== orderId) {
      return entry;
    }
    return patch(entry as OrderLike);
  });
}

function patchNested(list: unknown, orderId: string, patch: OrderPatcher): unknown {
  if (Array.isArray(list)) return patchOrderList(list, orderId, patch);
  if (list && typeof list === "object" && "data" in list) {
    const wrapped = list as { data?: unknown };
    return { ...wrapped, data: patchOrderList(wrapped.data, orderId, patch) };
  }
  return list;
}

function patchActiveOrder(cached: unknown, orderId: string, patch: OrderPatcher): unknown {
  if (!cached || typeof cached !== "object") return cached;
  const obj = cached as OrderLike;
  return obj.id === orderId
    ? patch(obj)
    : Array.isArray(cached)
      ? patchOrderList(cached, orderId, patch)
      : cached;
}

const ORDER_PREFIXES = ["adminOrders", "myActiveOrders", "adminActiveOrder"] as const;

export function patchOrderStatusInCache(
  queryClient: QueryClient,
  orderId: string,
  patch: OrderPatcher,
) {
  for (const prefix of ORDER_PREFIXES) {
    queryClient.setQueriesData({ queryKey: [prefix] }, (old) => {
      if (prefix === "adminActiveOrder") {
        return patchActiveOrder(old, orderId, patch);
      }
      return patchNested(old, orderId, patch);
    });
  }
}

export function setOrderStatusInCache(
  queryClient: QueryClient,
  orderId: string,
  status: string,
) {
  patchOrderStatusInCache(queryClient, orderId, (order) => ({
    ...order,
    status,
  }));
}

export function setBillRequestedInCache(
  queryClient: QueryClient,
  orderId: string,
) {
  patchOrderStatusInCache(queryClient, orderId, (order) => ({
    ...order,
    billRequested: true,
  }));
}

export interface OrdersSnapshot {
  key: readonly unknown[];
  data: unknown;
}

export async function cancelOrderQueries(queryClient: QueryClient) {
  await Promise.all(
    ORDER_PREFIXES.map((prefix) => queryClient.cancelQueries({ queryKey: [prefix] })),
  );
}

export function snapshotOrderQueries(queryClient: QueryClient): OrdersSnapshot[] {
  const snaps: OrdersSnapshot[] = [];
  for (const prefix of ORDER_PREFIXES) {
    for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: [prefix] })) {
      snaps.push({ key: queryKey, data });
    }
  }
  return snaps;
}

export function restoreOrderQueries(queryClient: QueryClient, snaps: OrdersSnapshot[]) {
  for (const { key, data } of snaps) {
    queryClient.setQueryData(key, data);
  }
}