import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import { addToWishlist, getWishlistIds, listWishlist, removeFromWishlist } from "./wishlist.service.js";

export const listWishlistHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await listWishlist(req.user!.id, req.query as any);
  res.status(200).json({ ...ok(result.items, "Wishlist fetched successfully"), meta: result.meta });
});

export const wishlistIdsHandler = asyncHandler(async (req: Request, res: Response) => {
  const ids = await getWishlistIds(req.user!.id);
  res.status(200).json(ok(ids, "Wishlist IDs fetched successfully"));
});

export const addWishlistHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await addToWishlist(req.user!.id, req.body.productId);
  res.status(result.created ? 201 : 200).json(ok(result.item, result.created ? "Added to wishlist" : "Already in wishlist"));
});

export const removeWishlistHandler = asyncHandler(async (req: Request, res: Response) => {
  const productId = Array.isArray(req.params.productId) ? req.params.productId[0] : req.params.productId;
  const result = await removeFromWishlist(req.user!.id, productId);
  res.status(200).json(ok(result, result.removed ? "Removed from wishlist" : "Item was not in wishlist"));
});
