import { z } from "zod";

const booleanFromString = z.preprocess((val) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    if (val.toLowerCase() === "true") return true;
    if (val.toLowerCase() === "false") return false;
  }
  return val;
}, z.boolean());

export const createProductSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().min(5).max(2000),
    image: z.string().url().optional().nullable(),
    categoryId: z.string().min(1, "categoryId is required"),
    storeId: z.string().min(1).optional(), // required for admin, inferred for manager
    regularPrice: z.coerce.number().positive("regularPrice must be greater than 0"),
    discountedPrice: z.coerce.number().min(0).optional().nullable(),
    unit: z.string().trim().min(1).max(50),
    stock: z.coerce.number().int().min(0).default(0),
    isAvailable: booleanFromString.optional().default(true),
  }),
});

export const updateProductSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(2).max(150).optional(),
      description: z.string().trim().min(5).max(2000).optional(),
      image: z.string().url().optional().nullable(),
      categoryId: z.string().min(1).optional(),
      regularPrice: z.coerce.number().positive().optional(),
      discountedPrice: z.coerce.number().min(0).optional().nullable(),
      unit: z.string().trim().min(1).max(50).optional(),
      stock: z.coerce.number().int().min(0).optional(),
      isAvailable: booleanFromString.optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
});

export const productIdParamSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const listProductsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    search: z.string().trim().optional(),
    category: z.string().trim().optional(),
    categoryId: z.string().optional(),
    storeId: z.string().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    isAvailable: z.enum(["true", "false"]).optional(),
    inStock: z.enum(["true", "false"]).optional(),
    featured: z.enum(["true", "false"]).optional(),
    sort: z.string().trim().optional(),
    sortBy: z
      .enum(["createdAt", "price", "name", "stock"])
      .optional()
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).optional().default("desc"),
  }),
});
