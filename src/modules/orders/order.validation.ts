import { z } from "zod";

export const createOrderSchema = z.object({
  body: z.object({
    deliveryName: z.string().trim().min(2).max(100),
    contactNumber: z.string().trim().min(6).max(30),
    deliveryAddress: z.string().trim().min(5).max(500),
    paymentMethod: z.enum(["cod", "sslcommerz"]),
    notes: z.string().trim().max(500).optional(),
  }),
});

export const orderIdParamSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const listOrdersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    status: z
      .enum([
        "pending",
        "confirmed",
        "processing",
        "cancelled",
        "ready_for_delivery",
        "out_for_delivery",
        "delivered",
      ])
      .optional(),
    paymentStatus: z.enum(["unpaid", "pending", "paid", "failed", "cancelled", "refunded"]).optional(),
  }),
});

export const updateOrderStatusSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    status: z.enum([
      "pending",
      "confirmed",
      "processing",
      "cancelled",
      "ready_for_delivery",
      "out_for_delivery",
      "delivered",
    ]),
  }),
});

export const cancelOrderSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      reason: z.string().trim().max(300).optional(),
    })
    .optional()
    .default({}),
});
