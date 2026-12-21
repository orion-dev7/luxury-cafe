"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

const THRESHOLD = 72;

interface PullToRefreshProps {
  onRefresh: () => void;
  children: React.ReactNode;
}

export default function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);
  const pulling = useRef(false);
  const hasTouch = useRef(false);

  const refresh = useCallback(() => {
    setRefreshing(true);
    Promise.resolve(onRefresh()).finally(() => {
      setRefreshing(false);
      setPull(0);
    });
  }, [onRefresh]);

  useEffect(() => {
    hasTouch.current =
      typeof window !== "undefined"
        ? window.matchMedia?.("(pointer: coarse)")?.matches ?? false
        : false;
    if (!hasTouch.current) return;

    const onTouchStart = (e: TouchEvent) => {
      if (window.scrollY <= 0 && !refreshing) {
        startY.current = e.touches[0]?.clientY ?? 0;
        pulling.current = true;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pulling.current || startY.current == null || refreshing) return;
      const dy = (e.touches[0]?.clientY ?? startY.current) - startY.current;
      if (dy <= 0 || window.scrollY > 0) {
        setPull(0);
        return;
      }
      if (e.cancelable) e.preventDefault();
      setPull(Math.min(dy / THRESHOLD, 1.5));
    };

    const onTouchEnd = () => {
      if (!pulling.current) return;
      pulling.current = false;
      startY.current = null;
      if (pull >= 1) {
        refresh();
      } else {
        setPull(0);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [pull, refreshing, refresh]);

  const show = refreshing || pull > 0;

  return (
    <div className="relative">
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center transition-opacity duration-200 ${
          show ? "opacity-100" : "opacity-0"
        }`}
        style={{ transform: `translateY(${refreshing ? 8 : Math.max(0, pull * 48)}px)` }}
        aria-hidden={!show}
      >
        <div className="mt-2 flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-lowest shadow-lg ring-1 ring-outline-variant">
          <Loader2
            size={20}
            className={`text-warning ${refreshing ? "animate-spin" : ""}`}
            style={{
              transform: refreshing ? undefined : `rotate(${pull * 360}deg)`,
              transition: refreshing ? undefined : "transform 120ms linear",
            }}
          />
        </div>
      </div>
      {children}
    </div>
  );
}