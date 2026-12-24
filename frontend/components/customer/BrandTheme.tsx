"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { publicApi } from "@/lib/api/public";
import { RestaurantSettings } from "@/types";
import {
  applyThemeToDocument,
  DEFAULT_THEME_VARS,
  deriveBranchTheme,
} from "@/lib/theme";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

function resolveBranchId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  const params = new URLSearchParams(window.location.search);
  const urlBranch = params.get("branchId") || params.get("branch");
  if (urlBranch && OBJECT_ID_REGEX.test(urlBranch)) return urlBranch;
  const stored = localStorage.getItem("digital_menu_branch");
  return stored && OBJECT_ID_REGEX.test(stored) ? stored : undefined;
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
      applyThemeToDocument(DEFAULT_THEME_VARS);
      return;
    }

    const settings: RestaurantSettings | undefined = data;
    const vars = deriveBranchTheme({
      primaryColor: settings?.settings?.primaryColor,
      secondaryColor: settings?.settings?.secondaryColor,
    });
    applyThemeToDocument(vars);
  }, [data, branchId]);

  return null;
}
