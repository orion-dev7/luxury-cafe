"use client";

import { TableStatus } from "@/types";

const ITEMS: { status: TableStatus; label: string; dot: string }[] = [
  { status: "AVAILABLE", label: "Available", dot: "bg-success" },
  { status: "OCCUPIED", label: "Occupied", dot: "bg-accent" },
  { status: "RESERVED", label: "Reserved", dot: "bg-info" },
  { status: "CLEANING", label: "Cleaning", dot: "bg-on-surface-faint" },
];

export default function TableStatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1">
      {ITEMS.map((item) => (
        <span
          key={item.status}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted"
        >
          <span className={`w-2 h-2 rounded-full ${item.dot}`} />
          {item.label}
        </span>
      ))}
    </div>
  );
}