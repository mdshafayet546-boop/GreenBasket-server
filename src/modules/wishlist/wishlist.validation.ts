import { z } from "zod";

export const addWishlistSchema = z.object({
  body: z.object({
    productId: z.string().min(1, "productId is required"),
  }),
});

export const removeWishlistSchema = z.object({
  params: z.object({
    productId: z.string().min(1, "productId is required"),
  }),
});

export const listWishlistQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
});
