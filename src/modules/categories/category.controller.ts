import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  createCategory,
  deleteCategory,
  getCategoryById,
  listCategories,
  updateCategory,
} from "./category.service.js";

const asString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "");

export const createCategoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const category = await createCategory(req.body, req.user!.id);
  res.status(201).json(ok(category, "Category created successfully"));
});

export const getCategoriesHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await listCategories(req.query as any);
  res.status(200).json(ok(result, "Categories fetched successfully"));
});

export const getCategoryByIdHandler = asyncHandler(async (req: Request, res: Response) => {
  const category = await getCategoryById(asString(req.params.id));
  res.status(200).json(ok(category, "Category fetched successfully"));
});

export const updateCategoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const category = await updateCategory(asString(req.params.id), req.body);
  res.status(200).json(ok(category, "Category updated successfully"));
});

export const deleteCategoryHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await deleteCategory(asString(req.params.id));
  res.status(200).json(ok(result, "Category deleted successfully"));
});
