import { notFound } from "next/navigation";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import FoodDetail from "@/components/customer/FoodDetail";

export default async function FoodDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ foodId: string }>;
  searchParams: { branchId?: string };
}) {
  const { foodId } = await params;
  const branchId = searchParams.branchId;

  const [food, allFoods] = await Promise.all([
    publicApi.getFoodDetail(foodId, branchId).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
    publicApi.getFoods(undefined, branchId).catch(() => []),
  ]);

  if (!food) notFound();

  if (branchId) {
    publicApi.trackFoodView(foodId, branchId).catch(() => {});
  }

  const relatedFoods = allFoods.filter((f) => f.categoryId === food.categoryId);

  return <FoodDetail food={food} relatedFoods={relatedFoods} />;
}
