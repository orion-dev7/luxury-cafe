"use client";

import { Printer } from "lucide-react";

import type { RestaurantSettings } from "@/types";

interface PrintProfilesSettingsProps {
  form: Partial<RestaurantSettings>;
  onChange: (patch: Partial<RestaurantSettings>) => void;
}

const inputClass =
  "w-full px-3 py-2 border border-outline-variant/50 rounded-lg font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary";

const printProfile = (form: Partial<RestaurantSettings>) => ({
  paperWidth: 80,
  showLogo: true,
  itemNameLanguage: "en" as const,
  kitchenCopies: 1,
  autoPrintKitchen: false,
  ...(form.settings?.printProfile ?? {}),
});

export function PrintProfilesSettings({
  form,
  onChange,
}: PrintProfilesSettingsProps) {
  const profile = printProfile(form);

  const patchProfile = (patch: Partial<RestaurantSettings["settings"]["printProfile"]>) => {
    onChange({
      settings: {
        ...form.settings,
        printProfile: { ...profile, ...patch },
      },
    });
  };

  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
            <Printer className="w-4 h-4 text-on-surface-muted" />
          </div>
          <div>
            <h2 className="font-bold text-on-surface text-sm">Print Profiles</h2>
            <p className="text-[11px] text-on-surface-faint">
              How receipts and kitchen tickets are printed for this branch.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Paper Width
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[58, 80].map((width) => (
                <button
                  key={width}
                  type="button"
                  onClick={() => patchProfile({ paperWidth: width })}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                    profile.paperWidth === width
                      ? "bg-primary text-white border-primary"
                      : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/50 hover:bg-surface-container"
                  }`}
                >
                  {width}mm
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Kitchen Copies
            </label>
            <input
              type="number"
              min={1}
              max={5}
              value={profile.kitchenCopies}
              onChange={(e) =>
                patchProfile({
                  kitchenCopies: Math.min(
                    5,
                    Math.max(1, Number(e.target.value) || 1),
                  ),
                })
              }
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Receipt Header
            </label>
            <input
              type="text"
              placeholder="e.g. Thank you for dining with us!"
              value={profile.headerText ?? ""}
              onChange={(e) => patchProfile({ headerText: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label className="block font-semibold text-on-surface-muted">
              Receipt Footer
            </label>
            <input
              type="text"
              placeholder="e.g. Orders over 500 ETB get free delivery"
              value={profile.footerText ?? ""}
              onChange={(e) => patchProfile({ footerText: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block font-semibold text-on-surface-muted">
            Item Name Language on Tickets
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: "en", label: "English" },
              { value: "am", label: "Amharic" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() =>
                  patchProfile({ itemNameLanguage: option.value as "en" | "am" })
                }
                className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${
                  profile.itemNameLanguage === option.value
                    ? "bg-primary text-white border-primary"
                    : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/50 hover:bg-surface-container"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        {[
          {
            key: "showLogo" as const,
            title: "Print Logo on Receipt",
            hint: "Include the branch logo at the top of receipts.",
            checked: profile.showLogo,
          },
          {
            key: "autoPrintKitchen" as const,
            title: "Auto-Print Kitchen Tickets",
            hint: "Automatically send a kitchen ticket when an order is confirmed.",
            checked: profile.autoPrintKitchen,
          },
        ].map((toggle) => (
          <div
            key={toggle.key}
            className="flex items-center justify-between gap-4"
          >
            <div>
              <span className="font-bold text-on-surface block text-sm">
                {toggle.title}
              </span>
              <span className="text-on-surface-muted text-[11px]">{toggle.hint}</span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={toggle.checked}
                onChange={(e) => patchProfile({ [toggle.key]: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-outline-variant/40 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-surface-container-lowest after:border-outline after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>
        ))}
      </section>
    </div>
  );
}