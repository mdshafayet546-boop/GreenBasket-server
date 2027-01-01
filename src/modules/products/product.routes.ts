import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { upload } from "../../middleware/upload.js";
import { validate } from "../../middleware/validate.js";
import {
  createProductHandler,
  deleteProductHandler,
  getMyStoreProductsHandler,
  getProductByIdHandler,
  getProductsHandler,
  updateProductHandler,
} from "./product.controller.js";
import {
  createProductSchema,
  listProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
} from "./product.validation.js";

export const productRouter = Router();

productRouter.get("/", validate(listProductsQuerySchema), getProductsHandler);
productRouter.get(
  "/my-store",
  authenticate,
  authorize("store_manager"),
  validate(listProductsQuerySchema),
  getMyStoreProductsHandler
);
productRouter.get("/:id", validate(productIdParamSchema), getProductByIdHandler);

productRouter.post(
  "/",
  authenticate,
  authorize("admin", "store_manager"),
  upload.single("image"),
  validate(createProductSchema),
  createProductHandler
);

productRouter.patch(
  "/:id",
  authenticate,
  authorize("admin", "store_manager"),
  upload.single("image"),
  validate(updateProductSchema),
  updateProductHandler
);

productRouter.delete(
  "/:id",
  authenticate,
  authorize("admin", "store_manager"),
  validate(productIdParamSchema),
  deleteProductHandler
);
