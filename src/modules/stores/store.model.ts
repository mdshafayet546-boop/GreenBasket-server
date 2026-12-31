import mongoose, { Schema } from "mongoose";

export type StoreStatus = "active" | "inactive" | "suspended";

export interface IStore {
  _id: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  logo?: string | null;
  address?: string;
  phone?: string;
  email?: string;
  status: StoreStatus;
  ownerManagerId?: mongoose.Types.ObjectId | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const storeSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true, unique: true },
    description: { type: String, trim: true, default: "" },
    logo: { type: String, default: null },
    address: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    status: {
      type: String,
      enum: ["active", "inactive", "suspended"],
      default: "active",
      index: true,
    },
    ownerManagerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, collection: "stores" }
);

storeSchema.index({ name: "text", description: "text", address: "text" });

export const StoreModel =
  (mongoose.models.Store as mongoose.Model<IStore>) ||
  mongoose.model<IStore>("Store", storeSchema);
