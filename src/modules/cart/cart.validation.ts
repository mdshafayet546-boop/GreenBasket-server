import { z } from "zod";

export const addCartItemSchema = z.object({
  body: z.object({
    productId: z.string().min(1, "productId is required"),
    quantity: z.coerce.number().int().min(1).max(100).default(1),
  }),
});

export const updateCartItemQuantitySchema = z.object({
  params: z.object({ productId: z.string().min(1) }),
  body: z
    .object({
      quantity: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional()
    .default({}),
});

export const cartItemParamSchema = z.object({
  params: z.object({ productId: z.string().min(1) }),
});
