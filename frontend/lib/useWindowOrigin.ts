"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

export function useWindowOrigin(): string {
  return useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => "",
  );
}