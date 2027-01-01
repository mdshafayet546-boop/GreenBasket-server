import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { buildPaginationMeta, getPagination } from "../../utils/pagination.js";
import { UserModel } from "../users/user.model.js";
import { StoreModel } from "../stores/store.model.js";
import { ProductModel } from "../products/product.model.js";
import { OrderModel } from "../orders/order.model.js";
import { TransactionModel } from "../payments/transaction.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label}`);
  return new mongoose.Types.ObjectId(id);
};

export const getAdminDashboardStats = async () => {
  const [
    totalCustomers,
    totalStoreManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    revenueAgg,
  ] = await Promise.all([
    UserModel.countDocuments({ role: "customer" }),
    UserModel.countDocuments({ role: "store_manager" }),
    StoreModel.countDocuments({}),
    ProductModel.countDocuments({}),
    OrderModel.countDocuments({}),
    OrderModel.countDocuments({ orderStatus: "pending" }),
    OrderModel.countDocuments({ orderStatus: "delivered" }),
    TransactionModel.aggregate([
      { $match: { status: "success" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
  ]);

  const revenue = revenueAgg[0]?.totalRevenue || 0;
  const successfulPayments = revenueAgg[0]?.count || 0;

  return {
    totalCustomers,
    totalStoreManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    totalRevenue: Number(Number(revenue).toFixed(2)),
    successfulPayments,
  };
};

export const getAdminTransactions = async (query: {
  page?: number;
  limit?: number;
  status?: string;
  paymentMethod?: string;
}) => {
  const { page, limit, skip } = getPagination(query.page, query.limit);
  const filter: Record<string, unknown> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;

  const [items, total] = await Promise.all([
    TransactionModel.find(filter)
      .populate("orderId", "orderNumber totalAmount orderStatus paymentStatus")
      .populate("customerId", "name email")
      .populate("storeId", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    TransactionModel.countDocuments(filter),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
};

export const getManagerDashboardStats = async (managerId: string, storeId?: string | null) => {
  if (!storeId) {
    throw new AppError(400, "You are not assigned to any store yet");
  }

  const storeObjectId = toObjectId(storeId, "store ID");
  const lowStockThreshold = 5;

  const [
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders,
    pendingOrders,
    completedOrders,
    salesAgg,
  ] = await Promise.all([
    ProductModel.countDocuments({ storeId: storeObjectId }),
    ProductModel.countDocuments({ storeId: storeObjectId, isAvailable: true, stock: { $gt: 0 } }),
    ProductModel.countDocuments({ storeId: storeObjectId, stock: { $gt: 0, $lte: lowStockThreshold } }),
    ProductModel.countDocuments({ storeId: storeObjectId, stock: 0 }),
    OrderModel.countDocuments({ storeId: storeObjectId }),
    OrderModel.countDocuments({ storeId: storeObjectId, orderStatus: "pending" }),
    OrderModel.countDocuments({ storeId: storeObjectId, orderStatus: "delivered" }),
    TransactionModel.aggregate([
      { $match: { storeId: storeObjectId, status: "success" } },
      { $group: { _id: null, totalSales: { $sum: "$amount" }, successfulPayments: { $sum: 1 } } },
    ]),
  ]);

  const totalSales = salesAgg[0]?.totalSales || 0;

  return {
    storeId,
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders,
    pendingOrders,
    completedOrders,
    totalSales: Number(Number(totalSales).toFixed(2)),
    successfulPayments: salesAgg[0]?.successfulPayments || 0,
  };
};

export const getCustomerDashboardStats = async (customerId: string) => {
  const customerObjectId = toObjectId(customerId, "customer ID");

  const [totalOrders, pendingOrders, completedOrders, cancelledOrders, recentOrders, transactions, spendingAgg] =
    await Promise.all([
      OrderModel.countDocuments({ customerId: customerObjectId }),
      OrderModel.countDocuments({ customerId: customerObjectId, orderStatus: "pending" }),
      OrderModel.countDocuments({ customerId: customerObjectId, orderStatus: "delivered" }),
      OrderModel.countDocuments({ customerId: customerObjectId, orderStatus: "cancelled" }),
      OrderModel.find({ customerId: customerObjectId })
        .populate("storeId", "name")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      TransactionModel.find({ customerId: customerObjectId })
        .populate("orderId", "orderNumber")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      TransactionModel.aggregate([
        { $match: { customerId: customerObjectId, status: "success" } },
        { $group: { _id: null, totalSpending: { $sum: "$amount" } } },
      ]),
    ]);

  const totalSpending = Number(Number(spendingAgg[0]?.totalSpending || 0).toFixed(2));

  const normalizedRecentOrders = recentOrders.map((order: any) => ({
    ...order,
    id: order._id?.toString?.() ?? order.id,
    total: order.totalAmount ?? order.total ?? 0,
    status: (order.orderStatus ?? order.status ?? "").toString().toUpperCase(),
    paymentStatus: (order.paymentStatus ?? "").toString().toUpperCase(),
  }));

  return {
    totalOrders,
    pendingOrders,
    completedOrders,
    deliveredOrders: completedOrders,
    cancelledOrders,
    totalSpending,
    recentOrders: normalizedRecentOrders,
    transactions,
  };
};
