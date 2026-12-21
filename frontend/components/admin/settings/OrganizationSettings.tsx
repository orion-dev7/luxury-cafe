"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2 } from "lucide-react";

import { adminApi, OrganizationProfile } from "@/lib/api/admin";
import { useLanguage } from "@/contexts/LanguageContext";

const inputClass =
  "w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary";

export function OrganizationSettings() {
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const [overrides, setOverrides] = useState<Partial<OrganizationProfile>>({});
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { data: organization, isLoading } = useQuery({
    queryKey: ["adminOrganizationProfile"],
    queryFn: adminApi.getOrganizationProfile,
  });

  const form: Partial<OrganizationProfile> = {
    name: overrides.name ?? organization?.name,
    email: overrides.email ?? organization?.email,
    phone: overrides.phone ?? organization?.phone,
    website: overrides.website ?? organization?.website,
    currency: overrides.currency ?? organization?.currency ?? "ETB",
  };

  const updateMutation = useMutation({
    mutationFn: (data: Partial<OrganizationProfile>) =>
      adminApi.updateOrganization(organization!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminOrganizationProfile"] });
      setOverrides({});
      setStatus({ type: "success", text: t("Organization profile saved successfully.") });
      setTimeout(() => setStatus(null), 4000);
    },
    onError: (err: Error) => {
      setStatus({ type: "error", text: err.message || t("Failed to save organization profile.") });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!form.name?.trim() || !organization?.id) return;
    updateMutation.mutate({
      name: form.name.trim(),
      email: form.email?.trim() || undefined,
      phone: form.phone?.trim() || undefined,
      website: form.website?.trim() || undefined,
      currency: form.currency?.trim() || "ETB",
    });
  };

  const apply = (patch: Partial<OrganizationProfile>) => {
    setOverrides((prev) => ({ ...prev, ...patch }));
  };

  if (isLoading) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-12 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-on-surface-faint" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-xs">
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
            <Building2 className="w-4 h-4 text-on-surface-muted" />
          </div>
          <div>
            <h2 className="font-bold text-on-surface text-sm">{t("Organization Profile")}</h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              {t("The business identity every branch belongs to.")}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              {t("Organization Name")}
            </label>
            <input
              type="text"
              value={form.name ?? ""}
              onChange={(event) => apply({ name: event.target.value })}
              className={inputClass}
              required
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              Email
            </label>
            <input
              type="email"
              value={form.email ?? ""}
              onChange={(event) => apply({ email: event.target.value })}
              placeholder="contact@example.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              Phone
            </label>
            <input
              type="tel"
              value={form.phone ?? ""}
              onChange={(event) => apply({ phone: event.target.value })}
              placeholder="+251 9XX XXX XXX"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              Website
            </label>
            <input
              type="url"
              value={form.website ?? ""}
              onChange={(event) => apply({ website: event.target.value })}
              placeholder="https://example.com"
              className={inputClass}
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              Currency
            </label>
            <input
              type="text"
              value={form.currency ?? "ETB"}
              onChange={(event) => apply({ currency: event.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        {status && (
          <p
            className={`p-3 rounded-lg text-xs font-medium border ${
              status.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            {status.text}
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={updateMutation.isPending || !form.name?.trim()}
          className="px-5 py-2.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary disabled:opacity-50 transition-colors cursor-pointer"
        >
          {updateMutation.isPending ? t("Saving Organization...") : t("Save Organization")}
        </button>
      </div>
    </form>
  );
}