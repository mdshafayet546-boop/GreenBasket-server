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

type MonthBucket = {
  year: number;
  month: number;
  label: string;
  start: Date;
  end: Date;
};

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const getLastMonthBuckets = (count: number): MonthBucket[] => {
  const now = new Date();
  const buckets: MonthBucket[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1, 0, 0, 0, 0));
    buckets.push({
      year: start.getUTCFullYear(),
      month: start.getUTCMonth() + 1,
      label: `${MONTH_LABELS[start.getUTCMonth()]} ${String(start.getUTCFullYear()).slice(-2)}`,
      start,
      end,
    });
  }

  return buckets;
};

type MonthlyRevenueAgg = { _id: { year: number; month: number }; revenue: number; successfulPayments: number };
type MonthlyOrdersAgg = { _id: { year: number; month: number }; orders: number; orderValue: number };
type OrderStatusAgg = { _id: string; count: number };
type TopProductAgg = { _id: mongoose.Types.ObjectId | string | null; name: string; totalSold: number; revenue: number };

export const getAdminDashboardStats = async () => {
  const monthBuckets = getLastMonthBuckets(6);
  const rangeStart = monthBuckets[0]?.start ?? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const rangeEnd = monthBuckets[monthBuckets.length - 1]?.end ?? new Date();

  const [
    totalCustomers,
    totalStoreManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    revenueAgg,
    monthlyRevenueAgg,
    monthlyOrdersAgg,
    ordersByStatusAgg,
    topProductsAgg,
  ] = await Promise.all([
    UserModel.countDocuments({ role: "customer" }),
    UserModel.countDocuments({ role: "store_manager" }),
    StoreModel.countDocuments({}),
    ProductModel.countDocuments({}),
    OrderModel.countDocuments({}),
    OrderModel.countDocuments({ orderStatus: "pending" }),
    OrderModel.countDocuments({ orderStatus: "delivered" }),
    TransactionModel.aggregate<{ _id: null; totalRevenue: number; count: number }>([
      { $match: { status: "success" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]),
    TransactionModel.aggregate<MonthlyRevenueAgg>([
      {
        $match: {
          status: "success",
        },
      },
      {
        $addFields: {
          revenueDate: { $ifNull: ["$paidAt", "$createdAt"] },
        },
      },
      {
        $match: {
          revenueDate: { $gte: rangeStart, $lt: rangeEnd },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$revenueDate" },
            month: { $month: "$revenueDate" },
          },
          revenue: { $sum: "$amount" },
          successfulPayments: { $sum: 1 },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    OrderModel.aggregate<MonthlyOrdersAgg>([
      {
        $match: {
          createdAt: { $gte: rangeStart, $lt: rangeEnd },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$createdAt" },
            month: { $month: "$createdAt" },
          },
          orders: { $sum: 1 },
          orderValue: { $sum: "$totalAmount" },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]),
    OrderModel.aggregate<OrderStatusAgg>([
      {
        $group: {
          _id: "$orderStatus",
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]),
    OrderModel.aggregate<TopProductAgg>([
      {
        $match: {
          orderStatus: { $ne: "cancelled" },
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          totalSold: { $sum: "$items.quantity" },
          revenue: { $sum: "$items.lineTotal" },
        },
      },
      { $sort: { totalSold: -1, revenue: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const revenue = revenueAgg[0]?.totalRevenue || 0;
  const successfulPayments = revenueAgg[0]?.count || 0;

  const monthlyRevenueMap = new Map<string, MonthlyRevenueAgg>();
  for (const item of monthlyRevenueAgg) {
    monthlyRevenueMap.set(`${item._id.year}-${item._id.month}`, item);
  }

  const monthlyOrdersMap = new Map<string, MonthlyOrdersAgg>();
  for (const item of monthlyOrdersAgg) {
    monthlyOrdersMap.set(`${item._id.year}-${item._id.month}`, item);
  }

  const monthlyRevenue = monthBuckets.map((bucket) => {
    const key = `${bucket.year}-${bucket.month}`;
    const revenueEntry = monthlyRevenueMap.get(key);
    const orderEntry = monthlyOrdersMap.get(key);
    return {
      month: bucket.label,
      revenue: Number(Number(revenueEntry?.revenue ?? 0).toFixed(2)),
      successfulPayments: revenueEntry?.successfulPayments ?? 0,
      orders: orderEntry?.orders ?? 0,
      orderValue: Number(Number(orderEntry?.orderValue ?? 0).toFixed(2)),
    };
  });

  const ordersByStatus = ordersByStatusAgg.map((item) => ({
    status: (item._id || "unknown").toString(),
    count: item.count,
  }));

  const topProducts = topProductsAgg.map((item) => ({
    productId: item._id ? item._id.toString() : null,
    name: item.name || "Unknown product",
    totalSold: item.totalSold,
    revenue: Number(Number(item.revenue ?? 0).toFixed(2)),
  }));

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
    monthlyRevenue,
    ordersByStatus,
    topProducts,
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
