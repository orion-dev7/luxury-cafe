import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IRecipe extends Document {
  foodId: Types.ObjectId;
  ingredients: {
    inventoryItemId: Types.ObjectId;
    quantity: number;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const recipeSchema: Schema = new Schema(
  {
    foodId: {
      type: Schema.Types.ObjectId,
      ref: 'Food',
      required: true,
      unique: true,
    },
    ingredients: [
      {
        inventoryItemId: {
          type: Schema.Types.ObjectId,
          ref: 'InventoryItem',
          required: true,
        },
        quantity: {
          type: Number,
          required: true,
          min: 0,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

export default mongoose.model<IRecipe>('Recipe', recipeSchema);
