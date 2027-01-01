import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { slugify } from "../../utils/slug.js";
import { CategoryModel } from "./category.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label}`);
  return new mongoose.Types.ObjectId(id);
};

export const createCategory = async (
  payload: { name: string; description?: string; image?: string | null; isActive?: boolean },
  adminId: string
) => {
  const slug = slugify(payload.name);
  const exists = await CategoryModel.findOne({ $or: [{ name: payload.name }, { slug }] }).lean();
  if (exists) throw new AppError(409, "Category already exists");

  const category = await CategoryModel.create({
    ...payload,
    slug,
    createdBy: toObjectId(adminId, "admin ID"),
  });
  return category.toObject();
};

export const listCategories = async (query: {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: "true" | "false";
}) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};
  if (query.isActive) filter.isActive = query.isActive === "true";
  if (query.search) {
    const regex = new RegExp(query.search, "i");
    filter.$or = [{ name: regex }, { description: regex }, { slug: regex }];
  }

  const [items, total] = await Promise.all([
    CategoryModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    CategoryModel.countDocuments(filter),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
};

export const getCategoryById = async (id: string) => {
  const category = await CategoryModel.findById(toObjectId(id, "category ID")).lean();
  if (!category) throw new AppError(404, "Category not found");
  return category;
};

export const updateCategory = async (id: string, payload: Record<string, unknown>) => {
  const category = await CategoryModel.findById(toObjectId(id, "category ID"));
  if (!category) throw new AppError(404, "Category not found");

  if (typeof payload.name === "string") {
    category.name = payload.name;
    category.slug = slugify(payload.name);
  }
  if (payload.description !== undefined) category.description = payload.description as string;
  if (payload.image !== undefined) category.image = payload.image as string | null;
  if (payload.isActive !== undefined) category.isActive = payload.isActive as boolean;

  await category.save();
  return category.toObject();
};

export const deleteCategory = async (id: string) => {
  const category = await CategoryModel.findById(toObjectId(id, "category ID"));
  if (!category) throw new AppError(404, "Category not found");
  await category.deleteOne();
  return { id: category._id.toString() };
};
