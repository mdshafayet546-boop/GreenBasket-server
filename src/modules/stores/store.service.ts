import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { UserModel } from "../users/user.model.js";
import { StoreModel } from "./store.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new mongoose.Types.ObjectId(id);
};

export const createStore = async (
  payload: {
    name: string;
    description?: string;
    logo?: string | null;
    address?: string;
    phone?: string;
    email?: string;
    status?: "active" | "inactive" | "suspended";
    ownerManagerId?: string | null;
  },
  adminId: string
) => {
  let ownerManagerId: mongoose.Types.ObjectId | null = null;

  if (payload.ownerManagerId) {
    ownerManagerId = toObjectId(payload.ownerManagerId, "ownerManagerId");
    const manager = await UserModel.findById(ownerManagerId);
    if (!manager || manager.role !== "store_manager") {
      throw new AppError(400, "ownerManagerId must belong to a valid store manager");
    }
    if (manager.storeId) {
      throw new AppError(409, "This manager is already assigned to another store");
    }
  }

  const store = await StoreModel.create({
    ...payload,
    ownerManagerId,
    createdBy: toObjectId(adminId, "admin ID"),
  });

  if (ownerManagerId) {
    await UserModel.findByIdAndUpdate(ownerManagerId, { $set: { storeId: store._id } });
  }

  return store.toObject();
};

export const listStores = async (query: {
  page?: number;
  limit?: number;
  search?: string;
  status?: "active" | "inactive" | "suspended";
}) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.search) {
    const regex = new RegExp(query.search, "i");
    filter.$or = [{ name: regex }, { description: regex }, { address: regex }];
  }

  const [items, total] = await Promise.all([
    StoreModel.find(filter)
      .populate("ownerManagerId", "name email role phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StoreModel.countDocuments(filter),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
};

export const getStoreById = async (id: string) => {
  const store = await StoreModel.findById(toObjectId(id, "store ID"))
    .populate("ownerManagerId", "name email role phone")
    .lean();
  if (!store) throw new AppError(404, "Store not found");
  return store;
};

export const getMyStore = async (managerId: string, storeId?: string | null) => {
  if (!storeId) {
    throw new AppError(404, "No store is assigned to this manager account");
  }

  const store = await StoreModel.findById(toObjectId(storeId, "store ID"))
    .populate("ownerManagerId", "name email role phone")
    .lean();
  if (!store) throw new AppError(404, "Store not found");

  const ownerId = store.ownerManagerId && typeof store.ownerManagerId === "object"
    ? String((store.ownerManagerId as { _id?: unknown })._id ?? "")
    : String(store.ownerManagerId ?? "");
  if (ownerId !== managerId) {
    throw new AppError(403, "You can only access your assigned store");
  }

  return store;
};

export const updateStore = async (
  id: string,
  payload: Record<string, unknown>,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const store = await StoreModel.findById(toObjectId(id, "store ID"));
  if (!store) throw new AppError(404, "Store not found");

  if (actor.role === "store_manager") {
    if (!actor.storeId || actor.storeId !== store._id.toString()) {
      throw new AppError(403, "You can only update your assigned store");
    }
  }

  Object.assign(store, payload);
  await store.save();
  return store.toObject();
};

export const deleteStore = async (id: string) => {
  const store = await StoreModel.findById(toObjectId(id, "store ID"));
  if (!store) throw new AppError(404, "Store not found");

  // Unassign manager if any
  if (store.ownerManagerId) {
    await UserModel.findByIdAndUpdate(store.ownerManagerId, { $set: { storeId: null } });
  }

  await store.deleteOne();
  return { id: store._id.toString() };
};

export const assignManagerToStore = async (storeId: string, managerId: string) => {
  const store = await StoreModel.findById(toObjectId(storeId, "store ID"));
  if (!store) throw new AppError(404, "Store not found");

  const manager = await UserModel.findById(toObjectId(managerId, "manager ID"));
  if (!manager || manager.role !== "store_manager") {
    throw new AppError(400, "managerId must belong to a valid store manager");
  }

  if (manager.storeId && manager.storeId.toString() !== store._id.toString()) {
    throw new AppError(409, "This manager is already assigned to another store");
  }

  // Unassign previous manager for this store
  if (store.ownerManagerId && store.ownerManagerId.toString() !== manager._id.toString()) {
    await UserModel.findByIdAndUpdate(store.ownerManagerId, { $set: { storeId: null } });
  }

  store.ownerManagerId = manager._id as any;
  await store.save();
  await UserModel.findByIdAndUpdate(manager._id, { $set: { storeId: store._id } });

  return getStoreById(store._id.toString());
};

export const updateStoreStatus = async (
  storeId: string,
  status: "active" | "inactive" | "suspended"
) => {
  const store = await StoreModel.findByIdAndUpdate(
    toObjectId(storeId, "store ID"),
    { $set: { status } },
    { new: true }
  ).lean();

  if (!store) throw new AppError(404, "Store not found");
  return store;
};
