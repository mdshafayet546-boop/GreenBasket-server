import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  getAdminDashboardStats,
  getAdminTransactions,
  getCustomerDashboardStats,
  getManagerDashboardStats,
} from "./dashboard.service.js";

export const adminStatsHandler = asyncHandler(async (_req: Request, res: Response) => {
  const stats = await getAdminDashboardStats();
  res.status(200).json(ok(stats, "Admin dashboard stats fetched successfully"));
});

export const adminTransactionsHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await getAdminTransactions(req.query as any);
  res.status(200).json(ok(result, "Transactions fetched successfully"));
});

export const managerStatsHandler = asyncHandler(async (req: Request, res: Response) => {
  const storeId = ((req.user as any)?.storeId?.toString?.() ?? (req.user as any)?.storeId ?? null) as string | null;
  const stats = await getManagerDashboardStats(req.user!.id, storeId);
  res.status(200).json(ok(stats, "Manager dashboard stats fetched successfully"));
});

export const customerStatsHandler = asyncHandler(async (req: Request, res: Response) => {
  const stats = await getCustomerDashboardStats(req.user!.id);
  res.status(200).json(ok(stats, "Customer dashboard stats fetched successfully"));
});
