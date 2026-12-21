import { Metadata } from "next";
import { publicApi } from "@/lib/api/public";
import CustomerMenu from "@/components/customer/CustomerMenu";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const FALLBACK_SETTINGS = { name: "DIGITAL MENU", settings: {} };

function sanitizeBranchId(raw: string | undefined): string | undefined {
  return raw && OBJECT_ID_REGEX.test(raw) ? raw : undefined;
}

export async function generateMetadata(): Promise<Metadata> {
  try {
    const settings = await publicApi.getRestaurant();
    return {
      title: settings.name || "Menu",
      openGraph: {
        title: settings.name,
        images: settings.bannerUrl ? [{ url: settings.bannerUrl }] : [],
      },
    };
  } catch {
    return {
      title: "Digital Menu",
    };
  }
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ branchId?: string }>;
}) {
  const { branchId: rawBranchId } = await searchParams;
  const branchId = sanitizeBranchId(rawBranchId);

  const [settings, categories, foods, promotions] = await Promise.all([
    publicApi.getRestaurant(branchId).catch(() => FALLBACK_SETTINGS),
    publicApi.getCategories(branchId).catch(() => []),
    publicApi.getFoods(undefined, branchId).catch(() => []),
    publicApi.getPromotions(branchId).catch(() => []),
  ]);

  return (
    <CustomerMenu
      settings={settings}
      categories={categories}
      foods={foods}
      promotions={promotions}
      branchId={branchId}
    />
  );
}
