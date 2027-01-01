import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { generateOrderNumber, generateTransactionId } from "../../utils/ids.js";
import { CartModel } from "../cart/cart.model.js";
import { ProductModel } from "../products/product.model.js";
import { TransactionModel } from "../payments/transaction.model.js";
import { OrderModel } from "./order.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const safe = String(id ?? "");
    const hint = safe && !/^[a-fA-F0-9]{24}$/.test(safe)
      ? " (expected a MongoDB ObjectId)"
      : "";
    throw new AppError(400, `Invalid ${label}${safe ? `: ${safe}` : ""}${hint}`);
  }
  return new mongoose.Types.ObjectId(id);
};

const DELIVERY_CHARGE = 60;

const withOptionalTransaction = async <T>(fn: (session: mongoose.ClientSession | null) => Promise<T>) => {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (error: any) {
    // Fallback for standalone MongoDB (no replica set / transactions unsupported)
    const msg = String(error?.message || "");
    if (
      msg.includes("Transaction numbers are only allowed") ||
      msg.includes("replica set") ||
      msg.includes("Transaction support")
    ) {
      return fn(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const restoreStockForOrder = async (order: any, session: mongoose.ClientSession | null) => {
  for (const item of order.items) {
    const opts = session ? { session } : {};
    await ProductModel.findByIdAndUpdate(
      item.productId,
      { $inc: { stock: item.quantity } },
      opts
    );
  }
};

const assertManagerOwnsStore = (actor: { role: string; storeId?: string | null }, storeId: string) => {
  if (actor.role === "store_manager") {
    const managerStoreId = actor.storeId?.toString();
    if (!managerStoreId || managerStoreId !== storeId) {
      throw new AppError(403, "You can only access orders for your assigned store");
    }
  }
};

const normalizeOrderForClient = (order: any) => {
  const id = order?._id?.toString?.() ?? order?.id;
  const customer = order?.customerId && typeof order.customerId === "object" && "name" in order.customerId
    ? {
        id: (order.customerId as any)._id?.toString?.() ?? (order.customerId as any).id,
        name: (order.customerId as any).name,
        email: (order.customerId as any).email,
        phone: (order.customerId as any).phone,
      }
    : undefined;

  return {
    ...order,
    id,
    total: order?.totalAmount ?? order?.total ?? 0,
    status: String(order?.orderStatus ?? order?.status ?? "").toUpperCase(),
    paymentStatus: String(order?.paymentStatus ?? "").toUpperCase(),
    paymentMethod: String(order?.paymentMethod ?? "").toUpperCase(),
    shippingAddress: order?.shippingAddress ?? {
      name: order?.deliveryName ?? "",
      phone: order?.contactNumber ?? "",
      address: order?.deliveryAddress ?? "",
      city: "",
    },
    ...(customer ? { user: customer } : {}),
  };
};

export const createOrder = async (
  customerId: string,
  payload: {
    deliveryName: string;
    contactNumber: string;
    deliveryAddress: string;
    paymentMethod: "cod" | "sslcommerz";
    notes?: string;
    items?: Array<{ productId: string; quantity: number }>;
  }
) => {
  const cart = await CartModel.findOne({ customerId: toObjectId(customerId, "customer ID") });

  // Prefer server cart (source of truth). Fall back to validated client-provided items
  // (productId + quantity only) when the server cart is empty (e.g. localStorage cart UI).
  const rawSourceItems: Array<{ productId: unknown; quantity: number; nameSnapshot?: string }> =
    cart && cart.items.length > 0
      ? (cart.items as any[]).map((i: any) => ({
          productId: i.productId,
          quantity: i.quantity,
          nameSnapshot: i.nameSnapshot,
        }))
      : (payload.items || []).map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
        }));

  // Merge duplicate product IDs (defensive; server cart is already normalized).
  const merged = new Map<string, { productId: unknown; quantity: number; nameSnapshot?: string }>();
  for (const item of rawSourceItems) {
    const key = String(item.productId);
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      merged.set(key, { ...item });
    }
  }
  const sourceItems = Array.from(merged.values());

  if (sourceItems.length === 0) {
    throw new AppError(400, "Your cart is empty. Please add products before placing an order.");
  }

  // Validate all products and compute totals from DB (never trust client-submitted prices/totals)
  const productIds = sourceItems.map((i) =>
    toObjectId(String(i.productId), "product ID")
  );
  const products = await ProductModel.find({ _id: { $in: productIds } }).lean();
  const productMap = new Map(products.map((p: any) => [p._id.toString(), p]));

  let subtotal = 0;
  const orderItems: any[] = [];
  let storeId: string | null = null;

  for (const item of sourceItems) {
    const product: any = productMap.get(String(item.productId));
    if (!product) {
      throw new AppError(400, `Product not found: ${item.nameSnapshot || String(item.productId)}`);
    }
    if (!product.isAvailable) throw new AppError(400, `${product.name} is not available`);
    if (product.stock < item.quantity) {
      throw new AppError(400, `Insufficient stock for ${product.name}. Available: ${product.stock}`);
    }

    const unitPrice = Number((product.discountedPrice ?? product.regularPrice).toFixed(2));
    const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
    subtotal += lineTotal;

    const itemStoreId = product.storeId.toString();
    if (!storeId) storeId = itemStoreId;
    if (storeId !== itemStoreId) {
      throw new AppError(400, "All items in an order must belong to the same store");
    }

    orderItems.push({
      productId: product._id,
      name: product.name,
      image: product.image ?? null,
      unit: product.unit,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
    });
  }

  if (!storeId) throw new AppError(400, "Could not determine store for order");

  subtotal = Number(subtotal.toFixed(2));
  const discount = 0;
  const deliveryCharge = DELIVERY_CHARGE;
  const totalAmount = Number((subtotal - discount + deliveryCharge).toFixed(2));
  const orderNumber = generateOrderNumber();
  const tranId = generateTransactionId();

  const result = await withOptionalTransaction(async (session) => {
    const sessionOpts = session ? { session } : {};

    // Decrement stock atomically per item
    for (const item of orderItems) {
      const updated = await ProductModel.findOneAndUpdate(
        { _id: item.productId, stock: { $gte: item.quantity }, isAvailable: true },
        { $inc: { stock: -item.quantity } },
        { new: true, ...sessionOpts }
      );
      if (!updated) {
        throw new AppError(400, `Insufficient stock for ${item.name} while placing order`);
      }
    }

    const [order] = await OrderModel.create(
      [
        {
          orderNumber,
          customerId: toObjectId(customerId, "customer ID"),
          storeId: toObjectId(storeId!, "store ID"),
          items: orderItems,
          subtotal,
          discount,
          deliveryCharge,
          totalAmount,
          deliveryName: payload.deliveryName,
          contactNumber: payload.contactNumber,
          deliveryAddress: payload.deliveryAddress,
          paymentMethod: payload.paymentMethod,
          paymentStatus: payload.paymentMethod === "cod" ? "unpaid" : "pending",
          orderStatus: "pending",
          notes: payload.notes || "",
        },
      ],
      sessionOpts
    );

    const [transaction] = await TransactionModel.create(
      [
        {
          orderId: order._id,
          customerId: toObjectId(customerId, "customer ID"),
          storeId: toObjectId(storeId!, "store ID"),
          tranId,
          amount: totalAmount,
          currency: "BDT",
          paymentMethod: payload.paymentMethod,
          status: payload.paymentMethod === "cod" ? "pending" : "initiated",
        },
      ],
      sessionOpts
    );

    order.transactionId = transaction._id as any;
    await order.save(session ? { session } : undefined);

    // For COD, clear cart immediately (order placed). For SSLCommerz clear after payment success.
    if (payload.paymentMethod === "cod" && cart) {
      cart.items = [] as any;
      cart.subtotal = 0;
      cart.totalItems = 0;
      await cart.save(session ? { session } : undefined);
    }

    return { order: order.toObject(), transaction: transaction.toObject() };
  });

  return result;
};

export const getMyOrders = async (
  customerId: string,
  query: { page?: number; limit?: number; status?: string; paymentStatus?: string; q?: string; sort?: "newest" | "oldest" }
) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = { customerId: toObjectId(customerId, "customer ID") };
  if (query.status) filter.orderStatus = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.q) {
    const q = String(query.q).trim();
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { orderNumber: { $regex: safe, $options: "i" } },
      // Allow pasting the full Mongo id (no partial regex on ObjectId needed)
      ...(mongoose.Types.ObjectId.isValid(q) ? [{ _id: new mongoose.Types.ObjectId(q) }] : []),
    ];
  }

  const sort = query.sort === "oldest" ? { createdAt: 1 as const } : { createdAt: -1 as const };

  const [items, total] = await Promise.all([
    OrderModel.find(filter)
      .populate("storeId", "name")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    OrderModel.countDocuments(filter),
  ]);

  return { items: items.map(normalizeOrderForClient), meta: buildPaginationMeta(total, page, limit) };
};

export const getOrderById = async (
  orderId: string,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const order = await OrderModel.findById(toObjectId(orderId, "order ID"))
    .populate("storeId", "name address phone")
    .populate("customerId", "name email phone")
    .populate("transactionId")
    .lean();

  if (!order) throw new AppError(404, "Order not found");

  if (actor.role === "customer" && order.customerId && (order.customerId as any)._id?.toString() !== actor.id && (order.customerId as any).toString() !== actor.id) {
    // when populated, customerId is object
    const orderCustomerId = typeof order.customerId === "object" && order.customerId !== null && "_id" in (order.customerId as any)
      ? (order.customerId as any)._id.toString()
      : (order.customerId as any).toString();
    if (orderCustomerId !== actor.id) {
      throw new AppError(403, "You can only access your own orders");
    }
  }

  if (actor.role === "store_manager") {
    const storeId = typeof order.storeId === "object" && order.storeId !== null && "_id" in (order.storeId as any)
      ? (order.storeId as any)._id.toString()
      : (order.storeId as any).toString();
    assertManagerOwnsStore(actor, storeId);
  }

  // admin can access all
  return normalizeOrderForClient(order);
};

export const getManagerOrders = async (
  actor: { id: string; role: string; storeId?: string | null },
  query: { page?: number; limit?: number; status?: string; paymentStatus?: string; q?: string; sort?: "newest" | "oldest" }
) => {
  if (actor.role !== "store_manager" && actor.role !== "admin") {
    throw new AppError(403, "Forbidden");
  }

  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};

  if (actor.role === "store_manager") {
    if (!actor.storeId) throw new AppError(400, "Manager is not assigned to any store");
    filter.storeId = toObjectId(actor.storeId, "store ID");
  }

  if (query.status) filter.orderStatus = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.q) {
    const q = String(query.q).trim();
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { orderNumber: { $regex: safe, $options: "i" } },
      ...(mongoose.Types.ObjectId.isValid(q) ? [{ _id: new mongoose.Types.ObjectId(q) }] : []),
    ];
  }

  const sort = query.sort === "oldest" ? { createdAt: 1 as const } : { createdAt: -1 as const };

  const [items, total] = await Promise.all([
    OrderModel.find(filter)
      .populate("customerId", "name email phone")
      .populate("storeId", "name")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    OrderModel.countDocuments(filter),
  ]);

  return { items: items.map(normalizeOrderForClient), meta: buildPaginationMeta(total, page, limit) };
};

const allowedTransitions: Record<string, string[]> = {
  pending: ["confirmed", "processing", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["ready_for_delivery", "cancelled"],
  ready_for_delivery: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export const updateOrderStatus = async (
  orderId: string,
  newStatus: string,
  actor: { id: string; role: string; storeId?: string | null }
) => {
  const order = await OrderModel.findById(toObjectId(orderId, "order ID"));
  if (!order) throw new AppError(404, "Order not found");

  if (actor.role === "store_manager") {
    assertManagerOwnsStore(actor, order.storeId.toString());
  }

  const current = order.orderStatus;
  const allowed = allowedTransitions[current] || [];
  if (!allowed.includes(newStatus)) {
    throw new AppError(400, `Cannot change order status from '${current}' to '${newStatus}'`);
  }

  // If cancelling from manager side, restore stock if it was reserved
  if (newStatus === "cancelled" && current !== "cancelled") {
    await restoreStockForOrder(order, null);
    if (order.paymentStatus === "paid") {
      order.paymentStatus = "refunded";
    } else if (order.paymentStatus === "pending") {
      order.paymentStatus = "cancelled";
    }
  }

  // If delivered and COD, mark paid
  if (newStatus === "delivered" && order.paymentMethod === "cod") {
    order.paymentStatus = "paid";
    if (order.transactionId) {
      await TransactionModel.findByIdAndUpdate(order.transactionId, {
        $set: { status: "success", paidAt: new Date() },
      });
    }
  }

  order.orderStatus = newStatus as any;
  if (newStatus === "cancelled") {
    order.cancelReason = order.cancelReason || "Cancelled by store";
  }

  await order.save();
  return order.toObject();
};

export const cancelOrder = async (
  orderId: string,
  actor: { id: string; role: string; storeId?: string | null },
  reason?: string
) => {
  const order = await OrderModel.findById(toObjectId(orderId, "order ID"));
  if (!order) throw new AppError(404, "Order not found");

  if (actor.role === "customer") {
    if (order.customerId.toString() !== actor.id) {
      throw new AppError(403, "You can only cancel your own orders");
    }
    // Customers can cancel only before processing/shipping
    if (!["pending", "confirmed"].includes(order.orderStatus)) {
      throw new AppError(400, "Order can no longer be cancelled at this stage");
    }
  } else if (actor.role === "store_manager") {
    assertManagerOwnsStore(actor, order.storeId.toString());
    if (["delivered", "cancelled"].includes(order.orderStatus)) {
      throw new AppError(400, `Cannot cancel an order that is already ${order.orderStatus}`);
    }
  } else if (actor.role !== "admin") {
    throw new AppError(403, "Forbidden");
  }

  if (order.orderStatus === "cancelled") {
    throw new AppError(400, "Order is already cancelled");
  }

  // Prevent cancelling a paid online order without a refund flow (mark refunded for tracking)
  await restoreStockForOrder(order, null);

  order.orderStatus = "cancelled";
  order.cancelReason = reason || (actor.role === "customer" ? "Cancelled by customer" : "Cancelled by admin/store");

  if (order.paymentStatus === "paid") {
    order.paymentStatus = "refunded";
  } else if (order.paymentStatus === "pending" || order.paymentStatus === "unpaid") {
    order.paymentStatus = "cancelled";
  }

  await order.save();

  if (order.transactionId) {
    await TransactionModel.findByIdAndUpdate(order.transactionId, {
      $set: { status: "cancelled" },
    });
  }

  return order.toObject();
};
