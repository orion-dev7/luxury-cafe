"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { publicApi } from "@/lib/api/public";
import { RestaurantSettings } from "@/types";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const DEFAULT_VARS: Record<string, string> = {
  "--color-primary": "#1e3a8a",
  "--color-accent": "#d97706",
  "--color-on-primary": "#ffffff",
  "--color-primary-light": "#3b5db6",
};

function resolveBranchId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const params = new URLSearchParams(window.location.search);
  const urlBranch = params.get("branchId") || params.get("branch");
  if (urlBranch && OBJECT_ID_REGEX.test(urlBranch)) return urlBranch;
  const stored = localStorage.getItem("digital_menu_branch");
  return stored && OBJECT_ID_REGEX.test(stored) ? stored : undefined;
}

function applyVars(vars: Record<string, string>) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

function darkenHex(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  const num = Number.parseInt(clean, 16);
  if (clean.length !== 6 || Number.isNaN(num)) return hex;
  const r = Math.max(0, Math.min(255, (num >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

function onPrimaryFor(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrast = (lum + 0.05) / 0.05;
  return contrast >= 7 ? "#1c1b1b" : "#ffffff";
}

export default function BrandTheme() {
  const [branchId, setBranchId] = useState<string | undefined>(() => resolveBranchId());

  useEffect(() => {
    const onRouteChange = () => setBranchId(resolveBranchId());
    window.addEventListener("popstate", onRouteChange);
    return () => window.removeEventListener("popstate", onRouteChange);
  }, []);

  const { data } = useQuery({
    queryKey: ["brandTheme", branchId ?? "default"],
    queryFn: () => publicApi.getRestaurant(branchId),
    staleTime: 1000 * 60 * 15,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.pathname.startsWith("/admin")) {
      applyVars(DEFAULT_VARS);
      return;
    }

    const settings: RestaurantSettings | undefined = data;
    const primary = settings?.settings?.primaryColor;
    const secondary = settings?.settings?.secondaryColor;

    if (!primary && !secondary) {
      applyVars(DEFAULT_VARS);
      return;
    }

    applyVars({
      "--color-primary": primary || DEFAULT_VARS["--color-primary"],
      "--color-on-primary": primary ? onPrimaryFor(primary) : DEFAULT_VARS["--color-on-primary"],
      "--color-primary-light": primary ? darkenHex(primary, -24) : DEFAULT_VARS["--color-primary-light"],
      "--color-accent": secondary || DEFAULT_VARS["--color-accent"],
    });
  }, [data]);

  return null;
}