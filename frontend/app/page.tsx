import type { Metadata } from "next";
import Link from "next/link";
import { Clock, MapPin, Phone, Store, UtensilsCrossed } from "lucide-react";

import { publicApi } from "@/lib/api/public";
import type { PublicBranch } from "@/types";
import CustomerMenu from "@/components/customer/CustomerMenu";

export const metadata: Metadata = {
  title: "Luxury Café — Menu",
  description:
    "Browse the Luxury Café menu and order from your table, for pickup, or for delivery.",
};

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

function sanitizeBranchId(raw: string | string[] | undefined): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && OBJECT_ID_REGEX.test(value) ? value : undefined;
}

function BranchPicker({ branches }: { branches: PublicBranch[] }) {
  return (
    <div className="min-h-screen bg-surface text-on-surface font-sans">
      <header className="relative overflow-hidden bg-primary text-on-primary">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-surface-container-lowest rounded-full -translate-x-1/2 -translate-y-1/2" />
          <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-surface-container-lowest rounded-full translate-x-1/3 translate-y-1/3" />
        </div>
        <div className="relative max-w-3xl mx-auto px-6 py-14 sm:py-20 text-center space-y-3">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-surface-container-lowest/20">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Luxury Café
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-lg mx-auto">
            Choose the branch you&apos;re ordering from to see its menu.
          </p>
          <p className="text-xs text-white/60 font-amharic">
            ምናሌውን ለማየት የሚያዝዙበትን ቅርንጫፍ ይምረጡ።
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-4">
        {branches.map((branch) => (
          <Link
            key={branch.id}
            href={`/b/${branch.slug}`}
            className="group flex flex-col sm:flex-row sm:items-center gap-4 rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-xs transition-all hover:border-primary/40 hover:shadow-md"
          >
            <div className="relative w-full sm:w-36 h-32 sm:h-24 rounded-2xl overflow-hidden bg-surface-container shrink-0 flex items-center justify-center">
              {branch.bannerUrl || branch.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={branch.bannerUrl || branch.logoUrl || ""}
                  alt={branch.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store className="w-7 h-7 text-on-surface-faint" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-on-surface truncate">
                  {branch.name}
                </h2>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    branch.isOpen && branch.isAcceptingOrders
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}
                >
                  {branch.isOpen && branch.isAcceptingOrders
                    ? "Open"
                    : branch.isOpen
                      ? "Not accepting orders"
                      : "Closed"}
                </span>
                {branch.deliveryEnabled && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                    Delivery
                  </span>
                )}
              </div>

              {branch.nameAm && (
                <p className="text-xs text-on-surface-muted font-amharic">
                  {branch.nameAm}
                </p>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-on-surface-muted">
                {branch.address && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                    {branch.address}
                  </span>
                )}
                {branch.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                    {branch.phone}
                  </span>
                )}
              </div>
            </div>

            <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary group-hover:opacity-95 shrink-0">
              View menu
            </span>
          </Link>
        ))}
      </main>

      <footer className="pb-10 pt-2 text-center text-[11px] text-on-surface-faint">
        <Clock className="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5" />
        Luxury Café · Digital Menu
      </footer>
    </div>
  );
}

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
        <p className="text-xs text-on-surface-muted leading-relaxed">{message}</p>
      </div>
    </div>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ branchId?: string | string[] }>;
}) {
  const { branchId: rawBranchId } = await searchParams;
  const requestedBranchId = sanitizeBranchId(rawBranchId);

  const branches = await publicApi.getBranches().catch(() => [] as PublicBranch[]);

  if (branches.length === 0) {
    return (
      <UnavailableNotice message="No branch is available right now. Please check back soon." />
    );
  }

  if (branches.length > 1 && !requestedBranchId) {
    return <BranchPicker branches={branches} />;
  }

  const branch =
    branches.find((item) => item.id === requestedBranchId) ?? branches[0];

  const menu = await publicApi
    .getMenu({ branchId: branch.id })
    .catch(() => null);

  if (!menu) {
    return (
      <UnavailableNotice message="We couldn't load this branch's menu. Please try again in a moment." />
    );
  }

  return (
    <CustomerMenu
      settings={menu.restaurant}
      categories={menu.categories}
      foods={menu.foods}
      branchId={branch.id}
      updatedAt={menu.updatedAt}
    />
  );
}
