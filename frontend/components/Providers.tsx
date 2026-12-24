"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { useState } from "react";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { CartProvider } from "@/contexts/CartContext";
import { BranchProvider } from "@/contexts/BranchContext";
import { Toaster } from "@/components/shared/Toast";
import { OfflineIndicator } from "@/components/shared/OfflineIndicator";
import BrandTheme from "@/components/customer/BrandTheme";

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <BrandTheme />
        <LanguageProvider>
          <BranchProvider>
            <CartProvider>{children}</CartProvider>
          </BranchProvider>
          <OfflineIndicator />
          <Toaster />
        </LanguageProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

