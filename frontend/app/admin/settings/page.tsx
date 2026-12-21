"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { RestaurantSettings } from "@/types";
import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { GeneralSettings } from "@/components/admin/settings/GeneralSettings";
import { BrandingSettings } from "@/components/admin/settings/BrandingSettings";
import { OperatingHoursSettings } from "@/components/admin/settings/OperatingHoursSettings";
import { SocialLinksSettings } from "@/components/admin/settings/SocialLinksSettings";
import { TaxPaymentSettings } from "@/components/admin/settings/TaxPaymentSettings";
import { QRCodeSettings } from "@/components/admin/settings/QRCodeSettings";
import { MenuUrlSettings } from "@/components/admin/settings/MenuUrlSettings";
import { AccountSettings } from "@/components/admin/settings/AccountSettings";
import { OrganizationSettings } from "@/components/admin/settings/OrganizationSettings";
import { PrintProfilesSettings } from "@/components/admin/settings/PrintProfilesSettings";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

type Tab =
  | "GENERAL"
  | "BRANDING"
  | "HOURS"
  | "SOCIAL"
  | "TAX"
  | "QR"
  | "PRINT"
  | "MENU_URL"
  | "ACCOUNT"
  | "ORGANIZATION";

const TABS: { id: Tab; label: string }[] = [
  { id: "GENERAL", label: "General" },
  { id: "BRANDING", label: "Branding" },
  { id: "HOURS", label: "Operating Hours" },
  { id: "SOCIAL", label: "Social Links" },
  { id: "TAX", label: "Tax & Payments" },
  { id: "QR", label: "QR Codes" },
  { id: "PRINT", label: "Print Profiles" },
  { id: "MENU_URL", label: "Menu URL" },
  { id: "ORGANIZATION", label: "Organization" },
  { id: "ACCOUNT", label: "Account" },
];

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { selectedBranch } = useBranch();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<Tab>("GENERAL");
  const [formOverrides, setFormOverrides] = useState<Partial<RestaurantSettings>>({});
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { data: settings, isLoading } = useQuery({
    queryKey: ["adminSettings"],
    queryFn: adminApi.getSettings,
  });

  // Deeply merge fetched settings with local form overrides
  const form: Partial<RestaurantSettings> = {
    ...settings,
    ...formOverrides,
    settings: {
      logoUrl: settings?.settings?.logoUrl ?? "",
      primaryColor: settings?.settings?.primaryColor ?? "#1E3A8A",
      secondaryColor: settings?.settings?.secondaryColor ?? "#3B82F6",
      ...settings?.settings,
      ...formOverrides.settings,
    },
    openingHours: formOverrides.openingHours ?? settings?.openingHours,
    socialLinks: formOverrides.socialLinks ?? settings?.socialLinks,
  };

  const updateMutation = useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
      setFormOverrides({});
      setStatusMessage({ type: "success", text: "Settings saved successfully!" });
      setTimeout(() => setStatusMessage(null), 4000);
    },
    onError: (err: Error) => {
      setStatusMessage({ type: "error", text: err.message || "Failed to update settings." });
    },
  });

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingLogo(true);
      setStatusMessage(null);
      const formData = new FormData();
      formData.append("logo", file);
      await adminApi.uploadLogo(formData);
      queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
      setStatusMessage({ type: "success", text: "Logo updated successfully!" });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to upload logo image." });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingBanner(true);
      setStatusMessage(null);
      const formData = new FormData();
      formData.append("banner", file);
      await adminApi.uploadBanner(formData);
      queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
      setStatusMessage({ type: "success", text: "Banner updated successfully!" });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to upload banner image." });
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const applyPatch = (patch: Partial<RestaurantSettings>) => {
    setFormOverrides((prev) => ({ ...prev, ...patch }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    updateMutation.mutate(form);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <LoadingSpinner size="md" label={t("Loading settings…")} />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold text-on-surface">{t("Settings")}</h1>
        <p className="text-xs text-on-surface-muted mt-1">
          {t("Manage branch identity, branding, hours, and more.")}
        </p>
      </div>

      <div className="flex items-center space-x-1 border-b border-outline-variant/50 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold transition-colors border-b-2 whitespace-nowrap ${
              activeTab === tab.id
                ? "border-primary text-on-surface"
                : "border-transparent text-on-surface-muted hover:text-on-surface-muted"
            }`}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      {statusMessage && (
        <div
          className={`p-3 rounded-lg text-xs font-medium border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {t(statusMessage.text)}
        </div>
      )}

      {activeTab === "GENERAL" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <GeneralSettings form={form} onChange={applyPatch} />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="General"
            t={t}
          />
        </form>
      )}

      {activeTab === "BRANDING" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <BrandingSettings
            form={form}
            onChange={applyPatch}
            isUploadingLogo={isUploadingLogo}
            isUploadingBanner={isUploadingBanner}
            onLogoUpload={handleLogoUpload}
            onBannerUpload={handleBannerUpload}
          />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="Branding"
            t={t}
          />
        </form>
      )}

      {activeTab === "HOURS" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <OperatingHoursSettings
            hours={form.openingHours}
            onChange={(hours) => applyPatch({ openingHours: hours })}
          />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="Operating Hours"
            t={t}
          />
        </form>
      )}

      {activeTab === "SOCIAL" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <SocialLinksSettings form={form} onChange={applyPatch} />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="Social Links"
            t={t}
          />
        </form>
      )}

      {activeTab === "TAX" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <TaxPaymentSettings form={form} onChange={applyPatch} />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="Tax & Payments"
            t={t}
          />
        </form>
      )}

      {activeTab === "QR" && <QRCodeSettings branchId={selectedBranch?.id} />}

      {activeTab === "PRINT" && (
        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          <PrintProfilesSettings form={form} onChange={applyPatch} />
          <SaveBar
            isPending={updateMutation.isPending}
            tabLabel="Print Profiles"
            t={t}
          />
        </form>
      )}

      {activeTab === "MENU_URL" && (
        <MenuUrlSettings branchId={selectedBranch?.id} />
      )}

      {activeTab === "ORGANIZATION" && <OrganizationSettings />}

      {activeTab === "ACCOUNT" && <AccountSettings />}
    </div>
  );
}

function SaveBar({
  isPending,
  tabLabel,
  t,
}: {
  isPending: boolean;
  tabLabel: string;
  t: (key: string) => string;
}) {
  return (
    <div className="flex justify-end">
      <button
        type="submit"
        disabled={isPending}
        className="px-5 py-2.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary disabled:opacity-50 transition-colors cursor-pointer"
      >
        {isPending
          ? `${t("Saving")} ${tabLabel}...`
          : `${t("Save")} ${tabLabel}`}
      </button>
    </div>
  );
}