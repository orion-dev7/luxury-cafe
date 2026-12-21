"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound, Loader2 } from "lucide-react";

import { adminApi } from "@/lib/api/admin";
import { useLanguage } from "@/contexts/LanguageContext";

export function AccountSettings() {
  const { t } = useLanguage();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const { data: profile } = useQuery({
    queryKey: ["adminMe"],
    queryFn: adminApi.getMe,
  });

  const changePasswordMutation = useMutation({
    mutationFn: adminApi.changePassword,
    onSuccess: () => {
      setStatus({ type: "success", text: t("Password updated successfully.") });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err: Error) => {
      setStatus({ type: "error", text: err.message || t("Failed to update password.") });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);

    if (newPassword.length < 6) {
      setStatus({ type: "error", text: t("New password must be at least 6 characters.") });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ type: "error", text: t("Passwords do not match.") });
      return;
    }
    if (!currentPassword) {
      setStatus({ type: "error", text: t("Please enter your current password.") });
      return;
    }

    changePasswordMutation.mutate({ currentPassword, newPassword });
  };

  const inputClass =
    "w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary";

  return (
    <div className="space-y-6">
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
            <KeyRound className="w-4 h-4 text-on-surface-muted" />
          </div>
          <div>
            <h2 className="font-bold text-on-surface text-sm">{t("Change Password")}</h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              {profile?.email
                ? `${t("Signed in as")} ${profile.email}`
                : t("Update your login password.")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4">
          <div>
            <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
              {t("Current Password")}
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="••••••••"
              className={inputClass}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("New Password")}
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="At least 6 characters"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Confirm New Password")}
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Repeat new password"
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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={
                changePasswordMutation.isPending ||
                !currentPassword ||
                !newPassword ||
                !confirmPassword
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {changePasswordMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <KeyRound className="w-4 h-4" />
              )}
              {t("Update Password")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}