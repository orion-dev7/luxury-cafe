"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, KeyRound } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/client";
import {
  firstPasswordChangeErrorField,
  validatePasswordChange,
  type PasswordChangeErrors,
  type PasswordChangeField,
} from "@/lib/passwordChange";
import Button from "@/components/shared/Button";
import Modal from "@/components/shared/Modal";
import { useToast } from "@/components/shared/Toast";

interface ChangePasswordDialogProps {
  onClose: () => void;
}

export default function ChangePasswordDialog({
  onClose,
}: ChangePasswordDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [errors, setErrors] = useState<PasswordChangeErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const focusField = (field: PasswordChangeField) => {
    if (field === "currentPassword") currentRef.current?.focus();
    else if (field === "newPassword") newRef.current?.focus();
    else confirmRef.current?.focus();
  };

  const errorMessage = (
    field: PasswordChangeField,
    code: PasswordChangeErrors[PasswordChangeField],
  ): string => {
    if (!code) return "";
    if (code === "invalid") {
      return t(
        "Current password is incorrect.",
        "የአሁኑ የይለፍ ቃል የተሳሳተ ነው።",
        "Jechi darbii ammaa sirrii miti.",
      );
    }
    if (code === "tooShort") {
      return t(
        "Use at least 6 characters.",
        "ቢያንስ 6 ቁምፊዎችን ይጠቀሙ።",
        "Yoo xiqqaate qubee 6 fayyadami.",
      );
    }
    if (code === "sameAsCurrent") {
      return t(
        "Choose a password different from your current one.",
        "ከአሁኑ የተለየ የይለፍ ቃል ይምረጡ።",
        "Jecha darbii ammaa irraa adda ta'e filadhu.",
      );
    }
    if (code === "mismatch") {
      return t(
        "Passwords do not match.",
        "የይለፍ ቃላቱ አይመሳሰሉም።",
        "Jechoonni darbii wal hin fakkaatanu.",
      );
    }
    if (field === "currentPassword") {
      return t(
        "Enter your current password.",
        "የአሁኑን የይለፍ ቃል ያስገቡ።",
        "Jecha darbii ammaa galchi.",
      );
    }
    if (field === "newPassword") {
      return t(
        "Enter a new password.",
        "አዲስ የይለፍ ቃል ያስገቡ።",
        "Jecha darbii haaraa galchi.",
      );
    }
    return t(
      "Re-enter your new password.",
      "አዲሱን የይለፍ ቃል እንደገና ያስገቡ።",
      "Jecha darbii haaraa irra deebi'ii galchi.",
    );
  };

  const clearFieldError = (field: PasswordChangeField) => {
    setServerError(null);
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  };

  const mutation = useMutation({
    mutationFn: () =>
      adminApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      toast({
        type: "success",
        title: t(
          "Password updated",
          "የይለፍ ቃል ተቀይሯል",
          "Jechi darbii haaromfameera",
        ),
        description: t(
          "Other devices were signed out. You are still signed in here.",
          "ሌሎች መሣሪያዎች ወጥተዋል። እዚህ ገና ተገብተው ቀጥለዋል።",
          "Meeshaaleen biroo ba'anii jiru. Asitti ammuma seenaa jirta.",
        ),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors({});
      setServerError(null);
      onClose();
    },
    onError: (error: Error) => {
      if (error instanceof ApiError) {
        if (error.status === 401 && error.code === "INVALID_CURRENT_PASSWORD") {
          setErrors((previous) => ({
            ...previous,
            currentPassword: "invalid",
          }));
          currentRef.current?.focus();
          return;
        }
        if (error.status === 401) {
          queryClient.clear();
          router.replace("/admin/login");
          return;
        }
      }
      setServerError(
        t(
          "Could not update your password right now. Please try again.",
          "አሁን የይለፍ ቃልዎን ማዘመን አልተቻለም። እባክዎ እንደገና ይሞክሩ።",
          "Yeroo ammaa jecha darbii kee haaromsuu hin dandeenye. Maaloo irra deebi'ii yaali.",
        ),
      );
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setServerError(null);
    const nextErrors = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    setErrors(nextErrors);
    const firstInvalid = firstPasswordChangeErrorField(nextErrors);
    if (firstInvalid) {
      focusField(firstInvalid);
      return;
    }
    mutation.mutate();
  };

  const handleClose = () => {
    if (mutation.isPending) return;
    onClose();
  };

  const fieldClass = (field: PasswordChangeField) =>
    `min-h-11 w-full rounded-xl border bg-surface-container-lowest px-3.5 py-2.5 pr-12 text-sm text-on-surface transition-all placeholder:text-on-surface-faint focus:outline-none focus:ring-2 ${
      errors[field]
        ? "border-danger/60 focus:border-danger focus:ring-danger/20"
        : "border-outline-variant/60 focus:border-primary focus:ring-primary/20"
    }`;

  return (
    <Modal
      isOpen
      onClose={handleClose}
      title={t("Change password", "የይለፍ ቃል ቀይር", "Jecha darbii jijjiiri")}
      description={t(
        "Enter your current password, then choose a new one. Other devices will be signed out.",
        "የአሁኑን የይለፍ ቃል ያስገቡ፣ ከዚያም አዲስ ይምረጡ። ሌሎች መሣሪያዎች ይወጣሉ።",
        "Jecha darbii ammaa galchiitii haaraa filadhu. Meeshaaleen biroo ni ba'u.",
      )}
      size="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {serverError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger-container/60 p-3 text-xs font-semibold text-on-danger-container"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{serverError}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="change-current-password"
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t("Current password", "የአሁኑ የይለፍ ቃል", "Jecha darbii ammaa")}
          </label>
          <div className="relative">
            <input
              ref={currentRef}
              id="change-current-password"
              type={showPasswords ? "text" : "password"}
              autoComplete="current-password"
              autoFocus
              value={currentPassword}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                clearFieldError("currentPassword");
              }}
              aria-invalid={errors.currentPassword ? true : undefined}
              aria-describedby={
                errors.currentPassword
                  ? "change-current-password-error"
                  : undefined
              }
              className={fieldClass("currentPassword")}
            />
          </div>
          {errors.currentPassword && (
            <p
              id="change-current-password-error"
              className="mt-1.5 text-[11px] font-semibold text-danger"
            >
              {errorMessage("currentPassword", errors.currentPassword)}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="change-new-password"
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t("New password", "አዲስ የይለፍ ቃል", "Jecha darbii haaraa")}
          </label>
          <div className="relative">
            <input
              ref={newRef}
              id="change-new-password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => {
                setNewPassword(event.target.value);
                clearFieldError("newPassword");
                if (errors.confirmPassword === "mismatch") {
                  clearFieldError("confirmPassword");
                }
              }}
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby={
                errors.newPassword ? "change-new-password-error" : undefined
              }
              className={fieldClass("newPassword")}
            />
            <button
              type="button"
              onClick={() => setShowPasswords((value) => !value)}
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-on-surface-faint transition-colors hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
              aria-label={
                showPasswords
                  ? t(
                      "Hide passwords",
                      "የይለፍ ቃላትን ደብቅ",
                      "Jechoota darbii dhoksi",
                    )
                  : t(
                      "Show passwords",
                      "የይለፍ ቃላትን አሳይ",
                      "Jechoota darbii agarsiisi",
                    )
              }
            >
              {showPasswords ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.newPassword && (
            <p
              id="change-new-password-error"
              className="mt-1.5 text-[11px] font-semibold text-danger"
            >
              {errorMessage("newPassword", errors.newPassword)}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="change-confirm-password"
            className="mb-1.5 block text-xs font-semibold text-on-surface"
          >
            {t(
              "Confirm new password",
              "አዲሱን የይለፍ ቃል ያረጋግጡ",
              "Jecha darbii haaraa mirkaneessi",
            )}
          </label>
          <input
            ref={confirmRef}
            id="change-confirm-password"
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearFieldError("confirmPassword");
            }}
            aria-invalid={errors.confirmPassword ? true : undefined}
            aria-describedby={
              errors.confirmPassword
                ? "change-confirm-password-error"
                : undefined
            }
            className={fieldClass("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p
              id="change-confirm-password-error"
              className="mt-1.5 text-[11px] font-semibold text-danger"
            >
              {errorMessage("confirmPassword", errors.confirmPassword)}
            </p>
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-on-surface-muted">
          {t(
            "Use at least 6 characters. Changing your password keeps you signed in on this device.",
            "ቢያንስ 6 ቁምፊዎችን ይጠቀሙ። የይለፍ ቃልዎን መቀየር በዚህ መሣሪያ ላይ እንዲቀጥሉ ያደርጋል።",
            "Yoo xiqqaate qubee 6 fayyadami. Jecha darbii jijjiiruun meeshaa kana irratti akka seenaa turan si taasisa.",
          )}
        </p>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button
            variant="ghost"
            size="md"
            disabled={mutation.isPending}
            onClick={handleClose}
          >
            {t("Cancel", "ሰርዝ", "Haqi")}
          </Button>
          <Button
            type="submit"
            size="md"
            loading={mutation.isPending}
            icon={<KeyRound className="h-4 w-4" />}
          >
            {t("Update password", "የይለፍ ቃል አዘምን", "Jecha darbii haaromsi")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
