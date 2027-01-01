import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  addCartItemHandler,
  clearCartHandler,
  decreaseCartItemHandler,
  getCartHandler,
  increaseCartItemHandler,
  removeCartItemHandler,
} from "./cart.controller.js";
import {
  addCartItemSchema,
  cartItemParamSchema,
  updateCartItemQuantitySchema,
} from "./cart.validation.js";

export const cartRouter = Router();

cartRouter.use(authenticate, authorize("customer"));

cartRouter.get("/", getCartHandler);
cartRouter.post("/items", validate(addCartItemSchema), addCartItemHandler);
cartRouter.patch(
  "/items/:productId/increase",
  validate(updateCartItemQuantitySchema),
  increaseCartItemHandler
);
cartRouter.patch(
  "/items/:productId/decrease",
  validate(updateCartItemQuantitySchema),
  decreaseCartItemHandler
);
cartRouter.delete("/items/:productId", validate(cartItemParamSchema), removeCartItemHandler);
cartRouter.delete("/", clearCartHandler);
