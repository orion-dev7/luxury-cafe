"use client";

import type { RestaurantSettings } from "@/types";

interface GeneralSettingsProps {
  form: Partial<RestaurantSettings>;
  onChange: (patch: Partial<RestaurantSettings>) => void;
}

const inputClass =
  "w-full px-3 py-2 border border-outline-variant/50 rounded-lg font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary";

export function GeneralSettings({ form, onChange }: GeneralSettingsProps) {
  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <h2 className="font-bold text-on-surface text-sm">
          General Information
        </h2>

        <div className="space-y-1">
          <label className="block font-semibold text-on-surface-muted">
            Restaurant Name
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="English Name"
              value={form.name || ""}
              onChange={(e) => onChange({ name: e.target.value })}
              className={inputClass}
            />
            <input
              type="text"
              placeholder="Amharic Name"
              value={form.nameAm || ""}
              onChange={(e) => onChange({ nameAm: e.target.value })}
              className={`${inputClass} font-amharic`}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block font-semibold text-on-surface-muted">
            Description
          </label>
          <textarea
            placeholder="Short description shown to customers..."
            value={form.description || ""}
            onChange={(e) => onChange({ description: e.target.value })}
            rows={2}
            className={`${inputClass} resize-none`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Phone Number
            </label>
            <input
              type="tel"
              placeholder="+251 ..."
              value={form.phone || ""}
              onChange={(e) => onChange({ phone: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Email Address
            </label>
            <input
              type="email"
              placeholder="info@restaurant.com"
              value={form.email || ""}
              onChange={(e) => onChange({ email: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block font-semibold text-on-surface-muted">
            Physical Address
          </label>
          <input
            type="text"
            placeholder="Street address, City"
            value={form.address || ""}
            onChange={(e) => onChange({ address: e.target.value })}
            className={inputClass}
          />
        </div>
      </section>
    </div>
  );
}