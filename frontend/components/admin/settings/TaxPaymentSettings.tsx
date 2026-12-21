"use client";

import type { RestaurantSettings } from "@/types";

interface TaxPaymentSettingsProps {
  form: Partial<RestaurantSettings>;
  onChange: (patch: Partial<RestaurantSettings>) => void;
}

export function TaxPaymentSettings({
  form,
  onChange,
}: TaxPaymentSettingsProps) {
  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <h2 className="font-bold text-on-surface text-sm">
          Tax & Payment
        </h2>
        <p className="text-[11px] text-on-surface-faint">
          Applied automatically to all customer orders.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Tax Rate (%)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                value={form.taxRate ?? 0}
                onChange={(e) =>
                  onChange({ taxRate: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary"
              />
              <span className="text-xs text-on-surface-muted font-semibold">%</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 flex items-center justify-between">
        <div>
          <span className="font-bold text-on-surface block">
            Restaurant Open For Orders
          </span>
          <span className="text-on-surface-muted text-[11px]">
            Toggle whether the digital menu reflects open or closed status to
            customers.
          </span>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={form.isOpen ?? true}
            onChange={(e) => onChange({ isOpen: e.target.checked })}
            className="sr-only peer"
          />
          <div className="w-11 h-6 bg-outline-variant/40 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:border-outline after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
        </label>
      </section>
    </div>
  );
}