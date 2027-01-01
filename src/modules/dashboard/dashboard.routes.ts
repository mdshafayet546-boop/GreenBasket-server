import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  adminStatsHandler,
  adminTransactionsHandler,
  customerStatsHandler,
  managerStatsHandler,
} from "./dashboard.controller.js";

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);

const transactionsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    status: z.enum(["initiated", "pending", "success", "failed", "cancelled"]).optional(),
    paymentMethod: z.enum(["cod", "sslcommerz"]).optional(),
  }),
});

dashboardRouter.get("/admin", authorize("admin"), adminStatsHandler);
dashboardRouter.get("/admin/stats", authorize("admin"), adminStatsHandler);
dashboardRouter.get(
  "/admin/transactions",
  authorize("admin"),
  validate(transactionsQuerySchema),
  adminTransactionsHandler
);
dashboardRouter.get("/manager", authorize("store_manager"), managerStatsHandler);
dashboardRouter.get("/manager/stats", authorize("store_manager"), managerStatsHandler);
dashboardRouter.get("/customer", authorize("customer"), customerStatsHandler);
dashboardRouter.get("/customer/stats", authorize("customer"), customerStatsHandler);
