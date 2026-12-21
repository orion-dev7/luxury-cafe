"use client";

import { useState } from "react";
import { Copy, Check, Clock } from "lucide-react";
import type { OpeningHour } from "@/types";

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function to12H(time?: string) {
  if (!time) return "--";
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function summarizeHours(
  hours: OpeningHour[] | undefined,
): string | null {
  if (!hours || hours.length === 0) return null;

  let openFrom: number | null = null;
  let openTo: number | null = null;
  let firstOpenIndex = -1;

  for (let i = 0; i < DAY_SHORT.length; i++) {
    const h = hours.find((x) => x.dayOfWeek === i);
    if (h && !h.isClosed) {
      if (firstOpenIndex === -1) firstOpenIndex = i;
      openTo = i;
      if (openFrom === null) openFrom = i;
    }
  }

  if (openFrom === null) return "Closed";

  const get = (i: number) => hours.find((x) => x.dayOfWeek === i);
  const open = get(openFrom!);
  const close = get(openTo!);

  return `${DAY_SHORT[openFrom]}–${DAY_SHORT[openTo!]} ${to12H(
    open?.openTime,
  )} – ${to12H(close?.closeTime)}`;
}

interface OperatingHoursSettingsProps {
  hours?: OpeningHour[];
  onChange: (hours: OpeningHour[]) => void;
}

export function OperatingHoursSettings({
  hours,
  onChange,
}: OperatingHoursSettingsProps) {
  const [copied, setCopied] = useState(false);
  const normalized: OpeningHour[] = DAY_NAMES.map((_, dayOfWeek) => {
    return (
      hours?.find((h) => h.dayOfWeek === dayOfWeek) ?? {
        dayOfWeek,
        openTime: "08:00",
        closeTime: "22:00",
        isClosed: false,
      }
    );
  });

  const updateDay = (dayOfWeek: number, patch: Partial<OpeningHour>) => {
    onChange(
      normalized.map((h) =>
        h.dayOfWeek === dayOfWeek ? { ...h, ...patch } : h,
      ),
    );
  };

  const copyFrom: OpeningHour | undefined = normalized.find(
    (h) => !h.isClosed,
  );

  const copyToAll = () => {
    if (!copyFrom) return;
    onChange(
      normalized.map((h) => ({
        ...h,
        openTime: copyFrom.openTime,
        closeTime: copyFrom.closeTime,
        isClosed: h.isClosed,
      })),
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const summary = summarizeHours(normalized);

  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-on-surface text-sm">Operating Hours</h2>
          <button
            type="button"
            onClick={copyToAll}
            disabled={!copyFrom}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary disabled:opacity-40 transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3 h-3" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            Copy to All Days
          </button>
        </div>

        {summary && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>
              {DAY_SHORT[0]} to {DAY_SHORT[6]}:{" "}
              <span className="font-bold">{summary}</span>
            </span>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {normalized.map((h) => (
            <div
              key={h.dayOfWeek}
              className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                h.isClosed
                  ? "bg-surface-container border-outline-variant/50"
                  : "bg-surface-container-lowest border-outline-variant/50"
              }`}
            >
              <label className="inline-flex items-center cursor-pointer gap-2 w-28 shrink-0">
                <input
                  type="checkbox"
                  checked={!h.isClosed}
                  onChange={(e) =>
                    updateDay(h.dayOfWeek, { isClosed: !e.target.checked })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-outline-variant/50 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"
                />
                <span
                  className={`text-xs font-bold ${
                    h.isClosed ? "text-on-surface-faint" : "text-on-surface"
                  }`}
                >
                  {DAY_SHORT[h.dayOfWeek]}
                </span>
              </label>

              {h.isClosed ? (
                <span className="text-xs text-on-surface-faint font-medium">
                  Closed
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={h.openTime || "08:00"}
                    onChange={(e) =>
                      updateDay(h.dayOfWeek, { openTime: e.target.value })
                    }
                    className="px-2 py-1.5 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
                  />
                  <span className="text-xs text-on-surface-faint">to</span>
                  <input
                    type="time"
                    value={h.closeTime || "22:00"}
                    onChange={(e) =>
                      updateDay(h.dayOfWeek, { closeTime: e.target.value })
                    }
                    className="px-2 py-1.5 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}