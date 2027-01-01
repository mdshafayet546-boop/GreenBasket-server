import { z } from "zod";

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

export const createOrderSchema = z.object({
  body: z.preprocess((raw) => {
    const b = (raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {});
    const shipping =
      b.shippingAddress && typeof b.shippingAddress === "object"
        ? (b.shippingAddress as Record<string, unknown>)
        : undefined;

    const pick = (...values: unknown[]) => {
      for (const value of values) {
        const normalized = emptyToUndefined(value);
        if (typeof normalized === "string") return normalized;
      }
      return undefined;
    };

    const paymentRaw = pick(b.paymentMethod, b.payment_method);
    const paymentMethod = typeof paymentRaw === "string" ? paymentRaw.toLowerCase() : paymentRaw;

    const deliveryAddress =
      pick(b.deliveryAddress, shipping?.address, b.address) ??
      undefined;

    const composedAddress = [
      pick(b.deliveryAddress, shipping?.address, b.address),
      pick(shipping?.area, b.area),
      pick(shipping?.city, b.city),
      pick(shipping?.postalCode, b.postalCode),
    ]
      .filter((part): part is string => typeof part === "string" && part.length > 0)
      .join(", ");

    const rawItems = Array.isArray(b.items) ? b.items : undefined;
    const items = rawItems
      ?.map((entry) => {
        const item = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
        const quantityRaw = item.quantity;
        const quantity =
          typeof quantityRaw === "number"
            ? quantityRaw
            : typeof quantityRaw === "string" && quantityRaw.trim() !== ""
              ? Number(quantityRaw)
              : quantityRaw;
        return {
          productId: pick(item.productId, item.id, item._id),
          quantity,
        };
      })
      .filter((item) => typeof item.productId === "string");

    return {
      // Accept both canonical backend fields and the current frontend checkout payload.
      deliveryName: pick(b.deliveryName, shipping?.name, b.name),
      contactNumber: pick(b.contactNumber, shipping?.phone, b.phone),
      deliveryAddress: composedAddress || deliveryAddress,
      paymentMethod,
      notes: pick(b.notes, b.note),
      // If client provided items but none were valid, keep an empty array so schema
      // returns a clear validation error instead of silently falling back to server cart.
      ...(rawItems ? { items: items ?? [] } : {}),
    };
  }, z.object({
    deliveryName: z.string().trim().min(2, "Delivery name is required").max(100, "Delivery name is too long"),
    contactNumber: z
      .string()
      .trim()
      .min(6, "A valid contact number is required")
      .max(30, "Contact number is too long"),
    deliveryAddress: z.string().trim().min(5, "Delivery address is required").max(500, "Delivery address is too long"),
    paymentMethod: z.enum(["cod", "sslcommerz"], {
      message: "Payment method must be 'cod' or 'sslcommerz'",
    }),
    notes: z.string().trim().max(500, "Notes are too long").optional(),
    items: z
      .array(
        z.object({
          productId: z.string().min(1, "Product ID is required"),
          quantity: z.number().int("Quantity must be a whole number").positive("Quantity must be at least 1"),
        })
      )
      .min(1, "At least one item is required")
      .optional(),
  })),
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
    q: z.string().trim().max(80).optional(),
    sort: z.enum(["newest", "oldest"]).optional(),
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
