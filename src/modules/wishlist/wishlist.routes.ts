import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { addWishlistHandler, listWishlistHandler, removeWishlistHandler, wishlistIdsHandler } from "./wishlist.controller.js";
import { addWishlistSchema, listWishlistQuerySchema, removeWishlistSchema } from "./wishlist.validation.js";

export const wishlistRouter = Router();

wishlistRouter.use(authenticate, authorize("customer"));

wishlistRouter.get("/", validate(listWishlistQuerySchema), listWishlistHandler);
wishlistRouter.get("/ids", wishlistIdsHandler);
wishlistRouter.post("/", validate(addWishlistSchema), addWishlistHandler);
wishlistRouter.delete("/:productId", validate(removeWishlistSchema), removeWishlistHandler);
