import mongoose, { Schema } from "mongoose";

export interface IProduct {
  _id: mongoose.Types.ObjectId;
  name: string;
  description: string;
  image?: string | null;
  categoryId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  regularPrice: number;
  discountedPrice?: number | null;
  unit: string;
  stock: number;
  isAvailable: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    image: { type: String, default: null },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "Category",
      required: true,
      index: true,
    },
    storeId: {
      type: Schema.Types.ObjectId,
      ref: "Store",
      required: true,
      index: true,
    },
    regularPrice: { type: Number, required: true, min: 0 },
    discountedPrice: { type: Number, default: null, min: 0 },
    unit: { type: String, required: true, trim: true },
    stock: { type: Number, required: true, min: 0, default: 0 },
    isAvailable: { type: Boolean, default: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "products" }
);

productSchema.index({ name: "text", description: "text", unit: "text" });
productSchema.index({ storeId: 1, categoryId: 1, isAvailable: 1 });
productSchema.index({ regularPrice: 1 });
productSchema.index({ createdAt: -1 });

export const ProductModel =
  (mongoose.models.Product as mongoose.Model<IProduct>) ||
  mongoose.model<IProduct>("Product", productSchema);
