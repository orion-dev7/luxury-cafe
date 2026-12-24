import { notFound } from "next/navigation";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type { Food, RestaurantSettings } from "@/types";
import FoodDetail from "@/components/customer/FoodDetail";
import { getRelatedFoods } from "@/lib/menu";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

function sanitizeBranchId(
  raw: string | string[] | undefined,
): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && OBJECT_ID_REGEX.test(value) ? value : undefined;
}

export default async function FoodDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ foodId: string }>;
  searchParams: Promise<{ branchId?: string | string[] }>;
}) {
  const [{ foodId }, query] = await Promise.all([params, searchParams]);
  const branchId = sanitizeBranchId(query.branchId);

  const [food, allFoods] = await Promise.all([
    publicApi.getFoodDetail(foodId, branchId).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
    publicApi
      .getFoods(branchId ? { branchId } : undefined)
      .catch(() => [] as Food[]),
  ]);

  if (!food) notFound();

  const fullMenuFoods =
    allFoods.length > 0
      ? allFoods
      : await publicApi
          .getFoods({ branchId: branchId ?? food.branchId })
          .catch(() => [] as Food[]);

  const branchFoods = fullMenuFoods.filter(
    (item) => !food.branchId || item.branchId === food.branchId,
  );
  const relatedFoods = getRelatedFoods(food, branchFoods);

  const restaurant = await publicApi
    .getRestaurant(branchId ?? food.branchId)
    .catch(() => null as RestaurantSettings | null);
  const branchClosed = Boolean(
    restaurant &&
      (restaurant.isOpen === false || restaurant.isAcceptingOrders === false),
  );

  return (
    <FoodDetail
      food={food}
      relatedFoods={relatedFoods}
      branchClosed={branchClosed}
    />
  );
}
