import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategoriesHandler,
  getCategoryByIdHandler,
  updateCategoryHandler,
} from "./category.controller";
import {
  categoryIdParamSchema,
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from "./category.validation";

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
