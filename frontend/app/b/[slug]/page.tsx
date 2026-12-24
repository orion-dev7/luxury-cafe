import { Metadata } from "next";
import { publicApi } from "@/lib/api/public";
import type { PublicBranch, ResolvedTable } from "@/types";
import CustomerMenu from "@/components/customer/CustomerMenu";
import UnavailableNotice from "@/components/customer/UnavailableNotice";

export const metadata: Metadata = {
  title: "Luxury Café — Menu",
  description:
    "Browse the Luxury Café menu and order from your table, for pickup, or for delivery.",
};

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

  const [menu, tableResult, branches] = await Promise.all([
    publicApi.getMenu({ slug }).catch(() => null),
    token
      ? publicApi.resolveTable(slug, token).catch(() => null)
      : Promise.resolve<ResolvedTable | null>(null),
    publicApi.getBranches().catch(() => [] as PublicBranch[]),
  ]);

  if (!menu) {
    return (
      <UnavailableNotice
        messageEn="We couldn't load this branch's menu. Check the link or try again in a moment."
        messageAm="የዚህን ቅርንጫፍ ምናሌ መጫን አልተቻለንም። አገናኙን ያረጋግጡ ወይም ትንሽ ቆይተው እንደገና ይሞክሩ።"
        messageOm="Menyuu damee kanaa fe'uu hin dandeenye. Linkii sakatta'aa yookaan daqiiqaa muraasatiin deebi'ii yaalaa."
      />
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
      branches={branches}
    />
  );
}
