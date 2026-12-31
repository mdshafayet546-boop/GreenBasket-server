import mongoose, { Schema } from "mongoose";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "cancelled"
  | "ready_for_delivery"
  | "out_for_delivery"
  | "delivered";

export type PaymentStatus = "unpaid" | "pending" | "paid" | "failed" | "cancelled" | "refunded";
export type PaymentMethod = "cod" | "sslcommerz";

export interface IOrderItem {
  productId: mongoose.Types.ObjectId;
  name: string;
  image?: string | null;
  unit: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface IOrder {
  _id: mongoose.Types.ObjectId;
  orderNumber: string;
  customerId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  items: IOrderItem[];
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  totalAmount: number;
  deliveryName: string;
  contactNumber: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  transactionId?: mongoose.Types.ObjectId | null;
  notes?: string;
  cancelReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    image: { type: String, default: null },
    unit: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, index: true },
    items: { type: [orderItemSchema], required: true, default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    deliveryCharge: { type: Number, required: true, min: 0, default: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    deliveryName: { type: String, required: true, trim: true },
    contactNumber: { type: String, required: true, trim: true },
    deliveryAddress: { type: String, required: true, trim: true },
    paymentMethod: { type: String, enum: ["cod", "sslcommerz"], required: true },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending", "paid", "failed", "cancelled", "refunded"],
      default: "unpaid",
      index: true,
    },
    orderStatus: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "cancelled",
        "ready_for_delivery",
        "out_for_delivery",
        "delivered",
      ],
      default: "pending",
      index: true,
    },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction", default: null },
    notes: { type: String, default: "" },
    cancelReason: { type: String, default: null },
  },
  { timestamps: true, collection: "orders" }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ storeId: 1, createdAt: -1 });

export const OrderModel =
  (mongoose.models.Order as mongoose.Model<IOrder>) ||
  mongoose.model<IOrder>("Order", orderSchema);
