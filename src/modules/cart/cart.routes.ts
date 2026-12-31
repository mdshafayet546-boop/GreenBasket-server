import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  addCartItemHandler,
  clearCartHandler,
  decreaseCartItemHandler,
  getCartHandler,
  increaseCartItemHandler,
  removeCartItemHandler,
} from "./cart.controller";
import {
  addCartItemSchema,
  cartItemParamSchema,
  updateCartItemQuantitySchema,
} from "./cart.validation";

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
