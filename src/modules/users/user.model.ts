import mongoose, { Schema } from "mongoose";

export type UserRole = "admin" | "store_manager" | "customer";

export interface IUser {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role: UserRole;
  phone?: string | null;
  address?: string | null;
  isActive: boolean;
  storeId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

// This model maps to Better Auth's "user" collection.
// strict: false so Better Auth-managed fields are preserved.
const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    role: {
      type: String,
      enum: ["admin", "store_manager", "customer"],
      default: "customer",
      index: true,
    },
    phone: { type: String, default: null },
    address: { type: String, default: null },
    isActive: { type: Boolean, default: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", default: null, index: true },
  },
  {
    timestamps: true,
    collection: "user",
    strict: false,
  }
);

export const UserModel =
  (mongoose.models.User as mongoose.Model<IUser>) ||
  mongoose.model<IUser>("User", userSchema);
