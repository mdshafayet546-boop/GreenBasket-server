import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  cancelOrderHandler,
  createOrderHandler,
  getManagerOrdersHandler,
  getMyOrdersHandler,
  getOrderByIdHandler,
  updateOrderStatusHandler,
} from "./order.controller.js";
import {
  cancelOrderSchema,
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  updateOrderStatusSchema,
} from "./order.validation.js";

export const orderRouter = Router();

orderRouter.use(authenticate);

orderRouter.post("/", authorize("customer"), validate(createOrderSchema), createOrderHandler);
orderRouter.get("/my", authorize("customer"), validate(listOrdersQuerySchema), getMyOrdersHandler);
orderRouter.get("/my-orders", authorize("customer"), validate(listOrdersQuerySchema), getMyOrdersHandler);
orderRouter.get(
  "/store",
  authorize("store_manager", "admin"),
  validate(listOrdersQuerySchema),
  getManagerOrdersHandler
);
orderRouter.get("/:id", authorize("admin", "store_manager", "customer"), validate(orderIdParamSchema), getOrderByIdHandler);
orderRouter.patch(
  "/:id/status",
  authorize("admin", "store_manager"),
  validate(updateOrderStatusSchema),
  updateOrderStatusHandler
);
orderRouter.patch(
  "/:id/cancel",
  authorize("admin", "store_manager", "customer"),
  validate(cancelOrderSchema),
  cancelOrderHandler
);
