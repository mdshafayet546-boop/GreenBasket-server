import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  addItemToCart,
  clearCart,
  decreaseCartItem,
  getMyCart,
  increaseCartItem,
  removeCartItem,
} from "./cart.service.js";

const asString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "");

export const getCartHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await getMyCart(req.user!.id);
  res.status(200).json(ok(cart, "Cart fetched successfully"));
});

export const addCartItemHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await addItemToCart(req.user!.id, req.body.productId, req.body.quantity ?? 1);
  res.status(200).json(ok(cart, "Item added to cart"));
});

export const increaseCartItemHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await increaseCartItem(
    req.user!.id,
    asString(req.params.productId),
    req.body?.quantity ?? 1
  );
  res.status(200).json(ok(cart, "Cart item increased"));
});

export const decreaseCartItemHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await decreaseCartItem(
    req.user!.id,
    asString(req.params.productId),
    req.body?.quantity ?? 1
  );
  res.status(200).json(ok(cart, "Cart item decreased"));
});

export const removeCartItemHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await removeCartItem(req.user!.id, asString(req.params.productId));
  res.status(200).json(ok(cart, "Cart item removed"));
});

export const clearCartHandler = asyncHandler(async (req: Request, res: Response) => {
  const cart = await clearCart(req.user!.id);
  res.status(200).json(ok(cart, "Cart cleared"));
});
