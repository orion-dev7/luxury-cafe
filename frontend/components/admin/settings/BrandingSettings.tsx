"use client";

import Image from "next/image";
import type { RestaurantSettings } from "@/types";
import { ColorPicker } from "./ColorPicker";

interface BrandingSettingsProps {
  form: Partial<RestaurantSettings>;
  onChange: (patch: Partial<RestaurantSettings>) => void;
  isUploadingLogo: boolean;
  isUploadingBanner: boolean;
  onLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onBannerUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export function BrandingSettings({
  form,
  onChange,
  isUploadingLogo,
  isUploadingBanner,
  onLogoUpload,
  onBannerUpload,
}: BrandingSettingsProps) {
  const primary = form.settings?.primaryColor || "#1E3A8A";
  const secondary = form.settings?.secondaryColor || "#3B82F6";
  const logoUrl = form.settings?.logoUrl;
  const bannerUrl = form.bannerUrl || form.settings?.bannerUrl;

  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-on-surface text-sm">Theme Colors</h2>
          <p className="text-[11px] text-on-surface-faint">
            Pick a preset or choose your own
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ColorPicker
            label="Primary Color"
            value={primary}
            onChange={(value) =>
              onChange({
                settings: { ...form.settings, primaryColor: value },
              })
            }
          />
          <ColorPicker
            label="Secondary Color"
            value={secondary}
            onChange={(value) =>
              onChange({
                settings: { ...form.settings, secondaryColor: value },
              })
            }
          />
        </div>

        {/* Live menu preview */}
        <div className="pt-4 border-t border-outline-variant/40">
          <p className="block font-semibold text-on-surface-muted mb-2">
            Live Menu Preview
          </p>
          <div className="rounded-xl overflow-hidden border border-outline-variant/50">
            {bannerUrl ? (
              <div className="relative w-full h-24 bg-surface-container-high">
                <Image
                  src={bannerUrl}
                  alt="Banner preview"
                  fill
                  sizes="100vw"
                  className="object-cover"
                />
              </div>
            ) : (
              <div className="relative w-full h-16"
                style={{ backgroundColor: primary }}
              >
                <div className="absolute inset-0 flex items-center justify-center gap-3 px-4">
                  {logoUrl ? (
                    <div className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 bg-surface-container-lowest">
                      <Image
                        src={logoUrl}
                        alt="Logo preview"
                        fill
                        sizes="32px"
                        className="object-cover"
                      />
                    </div>
                  ) : null}
                  <span
                    className="font-bold text-sm truncate"
                    style={{ color: secondary }}
                  >
                    {form.name || "Restaurant Name"}
                  </span>
                </div>
              </div>
            )}

            <div className="p-4 space-y-2 bg-surface-container-lowest">
              <div className="flex gap-2">
                {["Popular", "Breakfast", "Main"].map((pill) => (
                  <span
                    key={pill}
                    className="inline-flex px-3 py-1 rounded-full text-[10px] font-semibold"
                    style={{ backgroundColor: `${primary}1A`, color: primary }}
                  >
                    {pill}
                  </span>
                ))}
              </div>
              <div className="h-2 rounded bg-surface-container-high" style={{ width: "70%" }} />
              <div className="h-2 rounded bg-surface-container-high" style={{ width: "50%" }} />
              <div
                className="inline-flex px-4 py-2 rounded-full text-[10px] font-bold"
                style={{ backgroundColor: primary, color: secondary }}
              >
                Add to Cart
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <h2 className="font-bold text-on-surface text-sm">Logo</h2>

        <div className="flex items-center space-x-4">
          {logoUrl ? (
            <div className="relative w-14 h-14 rounded-lg border border-outline-variant/50 overflow-hidden bg-surface-container shrink-0">
              <Image
                src={logoUrl}
                alt="Restaurant Logo"
                fill
                sizes="56px"
                className="object-cover"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-lg border border-outline-variant/50 bg-surface-container flex items-center justify-center text-[10px] text-on-surface-faint shrink-0">
              No Logo
            </div>
          )}

          <div className="space-y-1 w-full">
            <input
              type="file"
              accept="image/*"
              disabled={isUploadingLogo}
              onChange={onLogoUpload}
              className="block w-full text-xs text-on-surface-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-surface-container-high file:text-on-surface-muted hover:file:bg-outline-variant/40 cursor-pointer disabled:opacity-50"
            />
            {isUploadingLogo && (
              <p className="text-[11px] text-on-surface-muted">Uploading logo...</p>
            )}
          </div>
        </div>
      </section>

      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <h2 className="font-bold text-on-surface text-sm">Banner Image</h2>

        {bannerUrl && (
          <div className="relative w-full h-28 rounded-lg border border-outline-variant/50 overflow-hidden bg-surface-container">
            <Image
              src={bannerUrl}
              alt="Restaurant Banner"
              fill
              sizes="100vw"
              className="object-cover"
            />
          </div>
        )}

        <div className="flex gap-2 items-center">
          <input
            type="text"
            placeholder="Banner Image URL"
            value={bannerUrl || ""}
            onChange={(e) =>
              onChange({ bannerUrl: e.target.value })
            }
            className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary"
          />
          <input
            type="file"
            accept="image/*"
            disabled={isUploadingBanner}
            onChange={onBannerUpload}
            className="text-xs text-on-surface-muted file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-surface-container-high file:text-on-surface-muted hover:file:bg-outline-variant/40 cursor-pointer disabled:opacity-50 shrink-0"
          />
        </div>
        {isUploadingBanner && (
          <p className="text-[11px] text-on-surface-muted">Uploading banner...</p>
        )}
      </section>
    </div>
  );
}