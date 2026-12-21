"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Table } from "@/types";
import {
  UserRound,
  AlertCircle,
  Receipt,
  Clock,
  Armchair,
  CalendarClock,
} from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";

interface TableCardProps {
  table: Table;
  onView: () => void;
  onOpenTable: () => void;
  onReserve: () => void;
  onCancelReservation: () => void;
  onMarkAvailable: () => void;
}

const STATUS_CONFIG: Record<
  Table["status"],
  {
    badge: string;
    dot: string;
    ring: string;
    glow: string;
    accent: string;
    chip: string;
    label: string;
    text: string;
  }
> = {
  AVAILABLE: {
    badge: "bg-success-container text-on-success-container border-success/40",
    dot: "bg-success",
    ring: "shadow-success/20",
    glow: "from-success/25 via-transparent to-transparent",
    accent: "bg-success",
    chip: "bg-success/10 text-success",
    label: "Available",
    text: "text-success",
  },
  OCCUPIED: {
    badge: "bg-accent-container text-on-accent-container border-accent/40",
    dot: "bg-accent",
    ring: "shadow-accent/20",
    glow: "from-accent/25 via-transparent to-transparent",
    accent: "bg-accent",
    chip: "bg-accent/10 text-accent",
    label: "Occupied",
    text: "text-accent",
  },
  RESERVED: {
    badge: "bg-info-container text-on-info-container border-info/40",
    dot: "bg-info",
    ring: "shadow-info/20",
    glow: "from-info/25 via-transparent to-transparent",
    accent: "bg-info",
    chip: "bg-info/10 text-info",
    label: "Reserved",
    text: "text-info",
  },
  CLEANING: {
    badge: "bg-surface-container-high text-on-surface-muted border-outline-variant/40",
    dot: "bg-on-surface-faint",
    ring: "shadow-on-surface-faint/20",
    glow: "from-on-surface-faint/20 via-transparent to-transparent",
    accent: "bg-on-surface-faint",
    chip: "bg-surface-container-high text-on-surface-muted",
    label: "Cleaning",
    text: "text-on-surface-muted",
  },
};

function formatElapsed(iso: string, now: number) {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

function SeatIcons({ capacity }: { capacity: number }) {
  const shown = Math.min(capacity, 4);
  const extra = capacity - shown;
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: shown }).map((_, i) => (
        <Armchair key={i} className="w-3 h-3" />
      ))}
      {extra > 0 && (
        <span className="text-[9px] font-bold text-on-surface-muted ml-0.5">
          +{extra}
        </span>
      )}
    </span>
  );
}

export default function TableCard({
  table,
  onView,
  onOpenTable,
  onReserve,
  onCancelReservation,
  onMarkAvailable,
}: TableCardProps) {
  const style = STATUS_CONFIG[table.status];
  const [now, setNow] = useState(() => Date.now());

  // Keep elapsed timers fresh every 30s
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const isCleaning = table.status === "CLEANING";

  return (
    <motion.button
      layout
      type="button"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -3 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      onClick={onView}
      className={`relative w-full text-left bg-surface-container-lowest rounded-2xl overflow-hidden shadow-lg ${style.ring} ring-1 ring-outline-variant/30 transition-shadow duration-300 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer`}
    >
      {/* Status glow wash */}
      <div
        className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${style.glow} opacity-80`}
      />
      <div className={`absolute top-0 left-0 right-0 h-1 ${style.accent}`} />

      {/* Cleaning pulse */}
      {isCleaning && (
        <motion.div
          aria-hidden
          animate={{ opacity: [0.1, 0.35, 0.1] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
          className={`absolute inset-0 bg-surface-container-higher`}
        />
      )}

      <div className="relative p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          {/* Table number tile */}
          <div className="flex items-center gap-3">
            <div
              className={`relative w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center ${style.text}`}
            >
              <span className="text-2xl font-black tracking-tight">
                {table.tableNumber}
              </span>
              <span className="absolute bottom-1 text-[8px] font-extrabold uppercase tracking-widest opacity-60">
                table
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${style.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot} ${isCleaning ? "animate-pulse" : ""}`} />
                  {style.label}
                </span>
                {table.hasPendingServiceRequest && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-danger-container text-on-danger-container border border-danger/30"
                  >
                    <AlertCircle className="w-3 h-3" />
                  </motion.span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-on-surface-muted">
                <SeatIcons capacity={table.capacity} />
                <span className="font-semibold">{table.capacity} seats</span>
              </div>
            </div>
          </div>
        </div>

        {/* Reservation info */}
        {table.status === "RESERVED" && table.reservedForName && (
          <div className="flex items-center gap-1.5 text-[11px] text-info px-2.5 py-1.5 rounded-xl bg-info-container/60 border border-info/20">
            <CalendarClock className="w-3.5 h-3.5 shrink-0" />
            <span className="font-semibold truncate">
              {table.reservedForName}
            </span>
            {table.reservedAt && (
              <span className="shrink-0">
                · {formatElapsed(table.reservedAt, now)} ago
              </span>
            )}
          </div>
        )}

        {/* Waiter */}
        {table.assignedWaiter && (
          <div className="flex items-center gap-1.5 text-[11px] text-on-surface-muted">
            <Avatar
              name={table.assignedWaiter}
              size="sm"
              className="w-5 h-5 text-[9px]"
            />
            <span className="font-semibold truncate">
              {table.assignedWaiter}
            </span>
            <UserRound className="w-3 h-3 opacity-50" />
          </div>
        )}

        {/* Active order */}
        <div className="space-y-2">
          {table.activeOrder ? (
            <div className="px-3 py-2.5 rounded-xl bg-surface-container-low/70 border border-outline-variant/30 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-on-surface-muted">
                  <Receipt className="w-3.5 h-3.5 text-primary" />
                  <span className="font-bold text-on-surface">
                    {table.activeOrder.itemCount} items
                  </span>
                </div>
                <span className="font-black text-sm text-on-surface">
                  {(table.activeOrder.total || 0).toLocaleString()} ETB
                </span>
              </div>
              {table.activeOrder.openedAt && (
                <div className="flex items-center gap-1 text-on-surface-faint">
                  <Clock className="w-3 h-3" />
                  <span className="font-mono font-medium">
                    {formatElapsed(table.activeOrder.openedAt, now)}
                  </span>
                </div>
              )}
            </div>
          ) : table.status === "OCCUPIED" ? (
            <div className="px-3 py-2.5 rounded-xl bg-surface-container-low/60 border border-outline-variant/20 text-[11px] text-on-surface-faint font-medium">
              No active order
            </div>
          ) : null}
        </div>

        {/* Quick actions */}
        <div className="flex gap-2 pt-1">
          {table.status === "AVAILABLE" && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTable();
                }}
                className="flex-1 px-3 py-2 bg-primary text-on-primary rounded-xl text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all"
              >
                Seat Guests
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onReserve();
                }}
                className="flex-1 px-3 py-2 bg-surface-container-lowest border border-outline/40 text-on-surface rounded-xl text-[11px] font-bold hover:bg-surface-container active:scale-95 transition-all"
              >
                Reserve
              </button>
            </>
          )}

          {table.status === "RESERVED" && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenTable();
                }}
                className="flex-1 px-3 py-2 bg-primary text-on-primary rounded-xl text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all"
              >
                Seat Guests
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onCancelReservation();
                }}
                className="flex-1 px-3 py-2 bg-surface-container-lowest border border-outline/40 text-danger rounded-xl text-[11px] font-bold hover:bg-danger-container/50 active:scale-95 transition-all"
              >
                Cancel
              </button>
            </>
          )}

          {table.status === "CLEANING" && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onMarkAvailable();
              }}
              className="flex-1 px-3 py-2 bg-primary text-on-primary rounded-xl text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all"
            >
              Mark Available
            </button>
          )}

          {table.status === "OCCUPIED" && (
            <button className="flex-1 px-3 py-2 bg-surface-container-lowest border border-outline/40 text-on-surface rounded-xl text-[11px] font-bold">
              Tap for details
            </button>
          )}
        </div>
      </div>
    </motion.button>
  );
}