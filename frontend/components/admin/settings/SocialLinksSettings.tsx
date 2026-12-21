"use client";

import { Globe, Share2, Link2 } from "lucide-react";
import type { RestaurantSettings } from "@/types";

interface SocialLinksSettingsProps {
  form: Partial<RestaurantSettings>;
  onChange: (patch: Partial<RestaurantSettings>) => void;
}

const inputClass =
  "w-full px-3 py-2 border border-outline-variant/50 rounded-lg font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary";

export function SocialLinksSettings({
  form,
  onChange,
}: SocialLinksSettingsProps) {
  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <h2 className="font-bold text-on-surface text-sm">
          Website & Social Links
        </h2>
        <p className="text-[11px] text-on-surface-faint">
          These appear in the customer menu header.
        </p>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 font-semibold text-on-surface-muted">
              <Link2 className="w-3.5 h-3.5 text-on-surface-faint" />
              Website
            </label>
            <input
              type="url"
              placeholder="https://..."
              value={form.websiteUrl || ""}
              onChange={(e) => onChange({ websiteUrl: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 font-semibold text-on-surface-muted">
              <Globe className="w-3.5 h-3.5 text-on-surface-faint" />
              Facebook
            </label>
            <input
              type="url"
              placeholder="https://facebook.com/..."
              value={form.facebookUrl || ""}
              onChange={(e) => onChange({ facebookUrl: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 font-semibold text-on-surface-muted">
              <Share2 className="w-3.5 h-3.5 text-on-surface-faint" />
              Instagram
            </label>
            <input
              type="url"
              placeholder="https://instagram.com/..."
              value={form.instagramUrl || ""}
              onChange={(e) => onChange({ instagramUrl: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>
      </section>
    </div>
  );
}