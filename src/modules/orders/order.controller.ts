import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  cancelOrder,
  createOrder,
  getManagerOrders,
  getMyOrders,
  getOrderById,
  updateOrderStatus,
} from "./order.service.js";

const asString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "");
const actor = (req: Request) => ({
  id: req.user!.id,
  role: req.user!.role,
  storeId: ((req.user as any)?.storeId?.toString?.() ?? (req.user as any)?.storeId ?? null) as string | null,
});

export const createOrderHandler = asyncHandler(async (req: Request, res: Response) => {
  if (process.env.NODE_ENV !== "production") {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const items = Array.isArray(body.items) ? body.items : [];
    // Safe diagnostic log: no secrets/tokens/cookies; only payload shape.
    console.info("[orders] createOrder request", {
      userId: req.user?.id,
      fields: Object.keys(body),
      paymentMethod: body.paymentMethod,
      itemsCount: items.length,
      itemProductIds: items
        .slice(0, 10)
        .map((it) => (it && typeof it === "object" ? String((it as any).productId ?? "") : typeof it)),
      deliveryNameLen: typeof body.deliveryName === "string" ? body.deliveryName.length : null,
      contactNumberLen: typeof body.contactNumber === "string" ? body.contactNumber.length : null,
      deliveryAddressLen: typeof body.deliveryAddress === "string" ? body.deliveryAddress.length : null,
    });
  }

  const result = await createOrder(req.user!.id, req.body);
  res.status(201).json(ok(result, "Order placed successfully"));
});

export const getMyOrdersHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await getMyOrders(req.user!.id, req.query as any);
  res.status(200).json({
    ...ok(result.items, "Orders fetched successfully"),
    meta: result.meta,
  });
});

export const getOrderByIdHandler = asyncHandler(async (req: Request, res: Response) => {
  const order = await getOrderById(asString(req.params.id), actor(req));
  res.status(200).json(ok(order, "Order fetched successfully"));
});

export const getManagerOrdersHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await getManagerOrders(actor(req), req.query as any);
  res.status(200).json({
    ...ok(result.items, "Store orders fetched successfully"),
    meta: result.meta,
  });
});

export const updateOrderStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const order = await updateOrderStatus(asString(req.params.id), req.body.status, actor(req));
  res.status(200).json(ok(order, "Order status updated successfully"));
});

export const cancelOrderHandler = asyncHandler(async (req: Request, res: Response) => {
  const order = await cancelOrder(asString(req.params.id), actor(req), req.body?.reason);
  res.status(200).json(ok(order, "Order cancelled successfully"));
});
