import mongoose, { Schema } from "mongoose";

export interface IWishlistItem {
  _id: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  productId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const wishlistItemSchema = new Schema<IWishlistItem>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  },
  { timestamps: true, collection: "wishlist_items" }
);

wishlistItemSchema.index({ customerId: 1, productId: 1 }, { unique: true });
wishlistItemSchema.index({ customerId: 1, createdAt: -1 });

export const WishlistItemModel =
  (mongoose.models.WishlistItem as mongoose.Model<IWishlistItem>) ||
  mongoose.model<IWishlistItem>("WishlistItem", wishlistItemSchema);
