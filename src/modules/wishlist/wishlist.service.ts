import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { ProductModel } from "../products/product.model.js";
import { WishlistItemModel } from "./wishlist.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, `Invalid ${label}`);
  }
  return new mongoose.Types.ObjectId(id);
};

export const listWishlist = async (
  customerId: string,
  query: { page?: number; limit?: number }
) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter = { customerId: toObjectId(customerId, "customer ID") };

  const [items, total] = await Promise.all([
    WishlistItemModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate({
        path: "productId",
        populate: [
          { path: "categoryId", select: "name slug" },
          { path: "storeId", select: "name isActive" },
        ],
      })
      .lean(),
    WishlistItemModel.countDocuments(filter),
  ]);

  const mapped = items
    .map((item: any) => {
      const product = item.productId && typeof item.productId === "object" ? item.productId : null;
      if (!product) return null;
      return {
        id: item._id?.toString?.() ?? String(item._id),
        addedAt: item.createdAt,
        product: {
          ...product,
          id: product._id?.toString?.() ?? product.id,
        },
      };
    })
    .filter(Boolean);

  return { items: mapped, meta: buildPaginationMeta(total, page, limit) };
};

export const addToWishlist = async (customerId: string, productId: string) => {
  const customerObjectId = toObjectId(customerId, "customer ID");
  const productObjectId = toObjectId(productId, "product ID");

  const product = await ProductModel.findById(productObjectId).select("_id isAvailable").lean();
  if (!product) throw new AppError(404, "Product not found");

  const existing = await WishlistItemModel.findOne({ customerId: customerObjectId, productId: productObjectId });
  if (existing) {
    return { item: existing.toObject(), created: false };
  }

  const item = await WishlistItemModel.create({ customerId: customerObjectId, productId: productObjectId });
  return { item: item.toObject(), created: true };
};

export const removeFromWishlist = async (customerId: string, productId: string) => {
  const customerObjectId = toObjectId(customerId, "customer ID");
  const productObjectId = toObjectId(productId, "product ID");
  const deleted = await WishlistItemModel.findOneAndDelete({ customerId: customerObjectId, productId: productObjectId }).lean();
  if (!deleted) {
    // idempotent remove for better UX
    return { removed: false };
  }
  return { removed: true };
};

export const getWishlistIds = async (customerId: string) => {
  const items = await WishlistItemModel.find({ customerId: toObjectId(customerId, "customer ID") })
    .select("productId")
    .lean();
  return items.map((i: any) => i.productId.toString());
};
