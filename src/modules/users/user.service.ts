import mongoose from "mongoose";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../../config/auth.js";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { UserModel } from "./user.model.js";

type RegisterInput = {
  name: string;
  email: string;
  password: string;
  role: "customer" | "store_manager";
  phone?: string;
  address?: string;
  image?: string;
};

type LoginInput = {
  email: string;
  password: string;
};

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new mongoose.Types.ObjectId(id);
};

export const registerUser = async (input: RegisterInput, headers: Record<string, unknown>) => {
  const auth = getAuth();

  try {
    const result = await auth.api.signUpEmail({
      body: {
        name: input.name,
        email: input.email,
        password: input.password,
        role: input.role,
        phone: input.phone,
        address: input.address,
        ...(input.image ? { image: input.image } : {}),
      } as any,
      headers: fromNodeHeaders(headers as any),
      asResponse: true,
    });

    return result;
  } catch (error: any) {
    if (error?.statusCode || error?.status) {
      throw new AppError(error.statusCode || error.status, error.message || "Registration failed");
    }
    throw error;
  }
};

export const loginUser = async (input: LoginInput, headers: Record<string, unknown>) => {
  const auth = getAuth();

  const existing = await UserModel.findOne({ email: input.email.toLowerCase() }).select("isActive role").lean();
  if (existing && existing.isActive === false) {
    throw new AppError(403, "Your account is deactivated. Please contact an administrator.");
  }

  try {
    const result = await auth.api.signInEmail({
      body: {
        email: input.email,
        password: input.password,
      },
      headers: fromNodeHeaders(headers as any),
      asResponse: true,
    });

    return result;
  } catch (error: any) {
    if (error?.statusCode || error?.status) {
      throw new AppError(error.statusCode || error.status, error.message || "Login failed");
    }
    throw error;
  }
};

export const getCurrentUser = async (userId: string) => {
  const user = await UserModel.findById(userId).select("-password").lean();
  if (!user) {
    throw new AppError(404, "User not found");
  }
  return user;
};

export const updateCurrentUserProfile = async (
  userId: string,
  payload: { name?: string; phone?: string | null; address?: string | null; image?: string | null }
) => {
  const user = await UserModel.findByIdAndUpdate(
    userId,
    { $set: payload },
    { new: true, runValidators: true }
  )
    .select("-password")
    .lean();

  if (!user) {
    throw new AppError(404, "User not found");
  }

  return user;
};

export const listUsers = async (query: {
  page?: number;
  limit?: number;
  role?: "admin" | "store_manager" | "customer";
  search?: string;
  isActive?: "true" | "false";
}) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);

  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.isActive) filter.isActive = query.isActive === "true";
  if (query.search) {
    const regex = new RegExp(query.search, "i");
    filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
  }

  const [items, total] = await Promise.all([
    UserModel.find(filter).select("-password").sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    UserModel.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
};

export const listManagers = async (query: {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: "true" | "false";
}) => {
  return listUsers({ ...query, role: "store_manager" });
};

export const setManagerActivation = async (managerId: string, isActive: boolean) => {
  const _id = toObjectId(managerId, "manager ID");
  const manager = await UserModel.findById(_id);

  if (!manager) {
    throw new AppError(404, "Manager not found");
  }

  if (manager.role !== "store_manager") {
    throw new AppError(400, "The selected user is not a store manager");
  }

  manager.isActive = isActive;
  await manager.save();

  const { password, ...safe } = manager.toObject() as any;
  return safe;
};
