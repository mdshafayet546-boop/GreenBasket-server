import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategoriesHandler,
  getCategoryByIdHandler,
  updateCategoryHandler,
} from "./category.controller.js";
import {
  categoryIdParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from "./category.validation.js";

export const categoryRouter = Router();

categoryRouter.get("/", validate(listCategoriesQuerySchema), getCategoriesHandler);
categoryRouter.get("/:id", validate(categoryIdParamSchema), getCategoryByIdHandler);
categoryRouter.post("/", authenticate, authorize("admin"), validate(createCategorySchema), createCategoryHandler);
categoryRouter.patch(
  "/:id",
  authenticate,
  authorize("admin"),
  validate(updateCategorySchema),
  updateCategoryHandler
);
categoryRouter.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  validate(categoryIdParamSchema),
  deleteCategoryHandler
);
