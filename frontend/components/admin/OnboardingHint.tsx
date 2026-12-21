"use client";

import { useSyncExternalStore } from "react";
import { X, Sparkles } from "lucide-react";
import type { UserRole } from "@/types";

interface Hint {
  title: string;
  description: string;
  steps: string[];
}

const HINTS: Record<UserRole, Hint> = {
  OWNER: {
    title: "Welcome to Digital Menu",
    description:
      "Set up your restaurant to start taking orders on every screen.",
    steps: [
      "Add branches, staff and your menu items",
      "Open the cash register at the start of each day",
      "Print QR codes so customers can browse the menu on their phones",
    ],
  },
  MANAGER: {
    title: "Everything runs from here",
    description:
      "Keep an eye on the floor and business numbers across branches.",
    steps: [
      "Watch live tables and orders from the Tables screen",
      "Check daily sales and cashier settlements",
      "Review reports and inventory at the end of each day",
    ],
  },
  CASHIER: {
    title: "Your checkout desk",
    description:
      "Collect payments, split bills and settle waiter cash from one place.",
    steps: [
      "Open the cash register when your shift starts",
      "Confirm served orders and take payment",
      "Settle each waiter's cash so the balance matches",
    ],
  },
  WAITER: {
    title: "Serving tables",
    description:
      "Take orders, request the bill and hand off payments to the cashier.",
    steps: [
      "Open tables to start a new order",
      "Submit items to the kitchen as orders progress",
      "Tap Send Bill when the customer wants to pay",
    ],
  },
};

const STORAGE_KEY = "admin_onboarding_hint_v1";

function isDismissed(role: UserRole): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === role;
  } catch {
    return false;
  }
}

function getSnapshot(role: UserRole) {
  return isDismissed(role);
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

export default function OnboardingHint({ role }: { role: UserRole }) {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => getSnapshot(role),
    () => false,
  );

  if (dismissed) return null;

  const hint = HINTS[role];
  const dismiss = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, role);
    } catch {
      /* storage unavailable — hint simply won't persist */
    }
  };

  return (
    <div className="relative mb-6 overflow-hidden rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-surface-container-lowest to-surface-container-lowest p-5 shadow-sm">
      <button
        type="button"
        onClick={dismiss}
        className="absolute top-3 right-3 rounded-lg p-1 text-on-surface-muted hover:bg-surface-container-high hover:text-on-surface transition-colors"
        aria-label="Dismiss onboarding hint"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-8">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-on-surface">{hint.title}</h3>
          <p className="mt-1 text-xs text-on-surface-muted">{hint.description}</p>
          <ul className="mt-3 space-y-1.5">
            {hint.steps.map((step, i) => (
              <li key={step} className="flex items-start gap-2 text-xs text-on-surface-muted">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                  {i + 1}
                </span>
                {step}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}