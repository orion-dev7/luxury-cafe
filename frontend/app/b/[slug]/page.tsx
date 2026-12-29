import { Metadata } from "next";
import { publicApi } from "@/lib/api/public";
import type { PublicBranch } from "@/types";
import CustomerMenu from "@/components/customer/CustomerMenu";
import UnavailableNotice from "@/components/customer/UnavailableNotice";

export const metadata: Metadata = {
  title: "Luxury Café — Menu",
  description:
    "Browse the Luxury Café menu and order for dine-in, pickup, or delivery.",
};

export default async function BranchMenuPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const [menu, branches] = await Promise.all([
    publicApi.getMenu({ slug }).catch(() => null),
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
      branches={branches}
    />
  );
}
