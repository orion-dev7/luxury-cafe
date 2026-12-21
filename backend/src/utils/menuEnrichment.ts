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

  return {
    ...doc,
    thumbnailUrl: imageUrls[0] || doc.imageUrl || undefined,
    dietarySummary,
  };
};

export const enrichFoodsForMenu = (foods: any[]) => foods.map(enrichFoodForMenu);