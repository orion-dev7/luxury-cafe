// Enrich a food document with fields the customer menu needs for fast rendering:
// - thumbnailUrl: first image (for fast card loading)
// - dietarySummary: display-ready list of dietary attribute labels
export const enrichFoodForMenu = (food: any) => {
  if (!food) return food;

  // Normalize Mongoose documents to plain objects so the spread below
  // never leaks internal state ($__ / _doc)
  const doc = food.toObject ? food.toObject() : food;

  const imageUrls = Array.isArray(doc.imageUrls)
    ? doc.imageUrls
    : doc.imageUrl
      ? [doc.imageUrl]
      : [];

  const dietarySummary: string[] = [];
  if (doc.isSpicy) dietarySummary.push('Spicy');
  if (doc.isVegetarian) dietarySummary.push('Vegetarian');
  if (doc.isVegan) dietarySummary.push('Vegan');
  if (doc.isGlutenFree) dietarySummary.push('Gluten-Free');

  // Customers never see deactivated option groups; unavailable options stay
  // visible (flagged) so the item sheet can disable them explicitly.
  const optionGroups = Array.isArray(doc.optionGroups)
    ? doc.optionGroups
        .filter((group: any) => group && group.isActive !== false)
        .map((group: any) => ({
          ...group,
          options: Array.isArray(group.options) ? group.options : [],
        }))
    : [];

  return {
    ...doc,
    optionGroups,
    allergens: Array.isArray(doc.allergens) ? doc.allergens : [],
    prepMinutes: doc.prepMinutes,
    relatedFoodIds: Array.isArray(doc.relatedFoodIds) ? doc.relatedFoodIds : [],
    thumbnailUrl: imageUrls[0] || doc.imageUrl || undefined,
    dietarySummary,
  };
};

export const enrichFoodsForMenu = (foods: any[]) => foods.map(enrichFoodForMenu);