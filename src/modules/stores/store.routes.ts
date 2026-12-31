import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  assignManagerHandler,
  createStoreHandler,
  deleteStoreHandler,
  getStoreByIdHandler,
  getStoresHandler,
  updateStoreHandler,
  updateStoreStatusHandler,
} from "./store.controller";
import {
  assignManagerSchema,
  createStoreSchema,
  listStoresQuerySchema,
  storeIdParamSchema,
  updateStoreSchema,
  updateStoreStatusSchema,
} from "./store.validation";

export const storeRouter = Router();

storeRouter.get("/", validate(listStoresQuerySchema), getStoresHandler);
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
