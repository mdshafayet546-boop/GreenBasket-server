import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { upload } from "../../middleware/upload";
import { validate } from "../../middleware/validate";
import {
  createProductHandler,
  deleteProductHandler,
  getProductByIdHandler,
  getProductsHandler,
  updateProductHandler,
} from "./product.controller";
import {
  createProductSchema,
  listProductsQuerySchema,
  productIdParamSchema,
  updateProductSchema,
} from "./product.validation";

export const productRouter = Router();

productRouter.get("/", validate(listProductsQuerySchema), getProductsHandler);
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
