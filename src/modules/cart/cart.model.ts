import mongoose, { Schema } from "mongoose";

export interface ICartItem {
  productId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  nameSnapshot: string;
  imageSnapshot?: string | null;
  unitSnapshot: string;
}

export interface ICart {
  _id: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  items: ICartItem[];
  subtotal: number;
  totalItems: number;
  createdAt: Date;
  updatedAt: Date;
}

const cartItemSchema = new Schema<ICartItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
    nameSnapshot: { type: String, required: true },
    imageSnapshot: { type: String, default: null },
    unitSnapshot: { type: String, required: true },
  },
  { _id: false }
);

const cartSchema = new Schema<ICart>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    items: { type: [cartItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    totalItems: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true, collection: "carts" }
);

export const CartModel =
  (mongoose.models.Cart as mongoose.Model<ICart>) ||
  mongoose.model<ICart>("Cart", cartSchema);
