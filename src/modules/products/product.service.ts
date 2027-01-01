import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { CategoryModel } from "../categories/category.model.js";
import { StoreModel } from "../stores/store.model.js";
import { ProductModel } from "./product.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label}`);
  return new mongoose.Types.ObjectId(id);
};

const ensureStoreAccess = async (storeId: string, actor: { id: string; role: string; storeId?: string | null }) => {
  const store = await StoreModel.findById(toObjectId(storeId, "store ID")).lean();
  if (!store) throw new AppError(404, "Store not found");

  if (actor.role === "store_manager") {
    const managerStoreId = actor.storeId?.toString();
    if (!managerStoreId || managerStoreId !== store._id.toString()) {
      throw new AppError(403, "You can only manage products for your assigned store");
    }
  }

  return store;
};

export const createProduct = async (
  payload: any,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const storeId =
    actor.role === "store_manager"
      ? actor.storeId?.toString()
      : payload.storeId;

  if (!storeId) {
    throw new AppError(400, "storeId is required");
  }

  await ensureStoreAccess(storeId, actor);

  const category = await CategoryModel.findById(toObjectId(payload.categoryId, "category ID")).lean();
  if (!category) throw new AppError(404, "Category not found");
  if (!category.isActive) throw new AppError(400, "Category is not active");

  if (payload.discountedPrice !== undefined && payload.discountedPrice !== null) {
    if (payload.discountedPrice > payload.regularPrice) {
      throw new AppError(400, "discountedPrice cannot be greater than regularPrice");
    }
  }

  const product = await ProductModel.create({
    name: payload.name,
    description: payload.description,
    image: payload.image ?? null,
    categoryId: toObjectId(payload.categoryId, "category ID"),
    storeId: toObjectId(storeId, "store ID"),
    regularPrice: payload.regularPrice,
    discountedPrice: payload.discountedPrice ?? null,
    unit: payload.unit,
    stock: payload.stock ?? 0,
    isAvailable: payload.isAvailable ?? true,
    createdBy: toObjectId(actor.id, "user ID"),
  });

  return product.toObject();
};

export const listProducts = async (query: any) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};

  const categoryParam = query.categoryId || query.category;
  if (categoryParam) {
    if (mongoose.Types.ObjectId.isValid(categoryParam)) {
      filter.categoryId = new mongoose.Types.ObjectId(categoryParam);
    } else {
      const category = await CategoryModel.findOne({ slug: categoryParam }).select("_id").lean();
      if (!category) {
        // Unknown category slug -> no results (do not throw; keeps listing endpoint forgiving)
        return { items: [], meta: buildPaginationMeta(0, page, limit) };
      }
      filter.categoryId = (category as any)._id;
    }
  }

  if (query.storeId) filter.storeId = toObjectId(query.storeId, "storeId");
  if (query.isAvailable) filter.isAvailable = query.isAvailable === "true";
  if (query.inStock) {
    filter.stock = query.inStock === "true" ? { $gt: 0 } : 0;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (query.minPrice !== undefined) priceFilter.$gte = query.minPrice;
    if (query.maxPrice !== undefined) priceFilter.$lte = query.maxPrice;
    // Filter on effective price approximation using regularPrice; simple and predictable.
    filter.regularPrice = priceFilter;
  }

  if (query.search) {
    const regex = new RegExp(query.search, "i");
    filter.$or = [{ name: regex }, { description: regex }, { unit: regex }];
  }

  const sortFieldMap: Record<string, string> = {
    createdAt: "createdAt",
    price: "regularPrice",
    name: "name",
    stock: "stock",
  };

  // Support frontend-friendly `sort` values (e.g. price-asc, name-asc, rating, featured).
  let sortField = sortFieldMap[query.sortBy || "createdAt"] || "createdAt";
  let sortOrder: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const sort = String(query.sort || "").trim();
  if (sort === "price-asc") { sortField = "regularPrice"; sortOrder = 1; }
  else if (sort === "price-desc") { sortField = "regularPrice"; sortOrder = -1; }
  else if (sort === "name-asc") { sortField = "name"; sortOrder = 1; }
  else if (sort === "rating") { sortField = "createdAt"; sortOrder = -1; } // no rating field in schema yet
  else if (sort === "featured" || sort === "newest") { sortField = "createdAt"; sortOrder = -1; }

  const [items, total] = await Promise.all([
    ProductModel.find(filter)
      .populate("categoryId", "name slug")
      .populate("storeId", "name status")
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
};

export const getProductById = async (id: string) => {
  const product = await ProductModel.findById(toObjectId(id, "product ID"))
    .populate("categoryId", "name slug")
    .populate("storeId", "name status address")
    .lean();
  if (!product) throw new AppError(404, "Product not found");
  return product;
};

export const updateProduct = async (
  id: string,
  payload: any,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const product = await ProductModel.findById(toObjectId(id, "product ID"));
  if (!product) throw new AppError(404, "Product not found");

  await ensureStoreAccess(product.storeId.toString(), actor);

  if (payload.categoryId) {
    const category = await CategoryModel.findById(toObjectId(payload.categoryId, "category ID")).lean();
    if (!category) throw new AppError(404, "Category not found");
  }

  const nextRegular = payload.regularPrice ?? product.regularPrice;
  const nextDiscounted =
    payload.discountedPrice !== undefined ? payload.discountedPrice : product.discountedPrice;
  if (nextDiscounted !== null && nextDiscounted !== undefined && nextDiscounted > nextRegular) {
    throw new AppError(400, "discountedPrice cannot be greater than regularPrice");
  }

  const allowed = [
    "name",
    "description",
    "image",
    "categoryId",
    "regularPrice",
    "discountedPrice",
    "unit",
    "stock",
    "isAvailable",
  ] as const;

  for (const key of allowed) {
    if (payload[key] !== undefined) {
      (product as any)[key] = payload[key];
    }
  }

  await product.save();
  return product.toObject();
};

export const deleteProduct = async (
  id: string,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const product = await ProductModel.findById(toObjectId(id, "product ID"));
  if (!product) throw new AppError(404, "Product not found");

  await ensureStoreAccess(product.storeId.toString(), actor);
  await product.deleteOne();
  return { id: product._id.toString() };
};
