import { Metadata } from "next";
import { Store } from "lucide-react";

import { publicApi } from "@/lib/api/public";
import type { ResolvedTable } from "@/types";
import CustomerMenu from "@/components/customer/CustomerMenu";

export const metadata: Metadata = {
  title: "Luxury Café — Menu",
  description:
    "Browse the Luxury Café menu and order from your table, for pickup, or for delivery.",
};

function UnavailableNotice({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6 font-sans">
      <div className="max-w-sm w-full rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-container text-on-surface-muted flex items-center justify-center">
          <Store className="w-6 h-6" />
        </div>
        <h1 className="text-base font-bold text-on-surface">
          Menu unavailable
        </h1>
        <p className="text-xs text-on-surface-muted leading-relaxed">
          {message}
        </p>
      </div>
    </div>
  );
}

export default async function BranchMenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const rawToken = Array.isArray(query.t) ? query.t[0] : query.t;
  const token = rawToken?.trim() || "";

  const [menu, tableResult] = await Promise.all([
    publicApi.getMenu({ slug }).catch(() => null),
    token
      ? publicApi.resolveTable(slug, token).catch(() => null)
      : Promise.resolve<ResolvedTable | null>(null),
  ]);

  if (!menu) {
    return (
      <UnavailableNotice message="We couldn't load this branch's menu. Check the link or try again in a moment." />
    );
  }

  const branchId = menu.restaurant.id;

  return (
    <CustomerMenu
      settings={menu.restaurant}
      categories={menu.categories}
      foods={menu.foods}
      branchId={branchId}
      updatedAt={menu.updatedAt}
      initialTableNumber={tableResult?.tableNumber}
      initialTableToken={token && tableResult ? token : undefined}
      tableTokenInvalid={Boolean(token) && !tableResult}
    />
  );
}
