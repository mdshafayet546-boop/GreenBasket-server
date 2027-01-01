import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  assignManagerHandler,
  createStoreHandler,
  deleteStoreHandler,
  getMyStoreHandler,
  getStoreByIdHandler,
  getStoresHandler,
  updateStoreHandler,
  updateStoreStatusHandler,
} from "./store.controller.js";
import {
  assignManagerSchema,
  createStoreSchema,
  listStoresQuerySchema,
  storeIdParamSchema,
  updateStoreSchema,
  updateStoreStatusSchema,
} from "./store.validation.js";

export const storeRouter = Router();

storeRouter.get("/", validate(listStoresQuerySchema), getStoresHandler);
storeRouter.get("/my-store", authenticate, authorize("store_manager"), getMyStoreHandler);
storeRouter.get("/:id", validate(storeIdParamSchema), getStoreByIdHandler);

storeRouter.post("/", authenticate, authorize("admin"), validate(createStoreSchema), createStoreHandler);
storeRouter.patch(
  "/:id",
  authenticate,
  authorize("admin", "store_manager"),
  validate(updateStoreSchema),
  updateStoreHandler
);
storeRouter.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  validate(storeIdParamSchema),
  deleteStoreHandler
);
storeRouter.patch(
  "/:id/assign-manager",
  authenticate,
  authorize("admin"),
  validate(assignManagerSchema),
  assignManagerHandler
);
storeRouter.patch(
  "/:id/status",
  authenticate,
  authorize("admin"),
  validate(updateStoreStatusSchema),
  updateStoreStatusHandler
);
