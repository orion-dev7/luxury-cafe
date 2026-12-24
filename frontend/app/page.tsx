import type { Metadata } from "next";

import { publicApi } from "@/lib/api/public";
import type { PublicBranch } from "@/types";
import CustomerMenu from "@/components/customer/CustomerMenu";
import BranchPicker from "@/components/customer/BranchPicker";
import UnavailableNotice from "@/components/customer/UnavailableNotice";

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
      <UnavailableNotice
        messageEn="No branch is available right now. Please check back soon."
        messageAm="በአሁኑ ጊዜ ምንም ቅርንጫፍ አይገኝም። እባክዎ በቅርቡ ይመልከቱ።"
        messageOm="Yeroo ammaa dameen hin argamu. Mee dhiyootti deebi'ii ilaalaa."
      />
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
      <UnavailableNotice
        messageEn="We couldn't load this branch's menu. Please try again in a moment."
        messageAm="የዚህን ቅርንጫፍ ምናሌ መጫን አልተቻለንም። እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።"
        messageOm="Menyuu damee kanaa fe'uu hin dandeenye. Mee daqiiqaa muraasatiin deebi'ii yaalaa."
      />
    );
  }

  return (
    <CustomerMenu
      settings={menu.restaurant}
      categories={menu.categories}
      foods={menu.foods}
      branchId={branch.id}
      updatedAt={menu.updatedAt}
      branches={branches}
    />
  );
}
