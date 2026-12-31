import mongoose, { Schema } from "mongoose";

export type TransactionStatus = "initiated" | "pending" | "success" | "failed" | "cancelled";
export type TransactionMethod = "cod" | "sslcommerz";

export interface ITransaction {
  _id: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  tranId: string;
  amount: number;
  currency: string;
  paymentMethod: TransactionMethod;
  status: TransactionStatus;
  gatewaySessionKey?: string | null;
  gatewayResponse?: Record<string, unknown> | null;
  valId?: string | null;
  paidAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, index: true },
    tranId: { type: String, required: true, unique: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: "BDT" },
    paymentMethod: { type: String, enum: ["cod", "sslcommerz"], required: true },
    status: {
      type: String,
      enum: ["initiated", "pending", "success", "failed", "cancelled"],
      default: "initiated",
      index: true,
    },
    gatewaySessionKey: { type: String, default: null },
    gatewayResponse: { type: Schema.Types.Mixed, default: null },
    valId: { type: String, default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true, collection: "transactions" }
);

transactionSchema.index({ createdAt: -1 });

export const TransactionModel =
  (mongoose.models.Transaction as mongoose.Model<ITransaction>) ||
  mongoose.model<ITransaction>("Transaction", transactionSchema);
