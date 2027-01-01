import mongoose from "mongoose";
import { AppError } from "../../utils/http.js";
import { ProductModel } from "../products/product.model.js";
import { CartModel } from "./cart.model.js";

const toObjectId = (id: string, label = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AppError(400, `Invalid ${label}`);
  return new mongoose.Types.ObjectId(id);
};

const recalcCart = (cart: any) => {
  let subtotal = 0;
  let totalItems = 0;
  for (const item of cart.items) {
    item.lineTotal = Number((item.unitPrice * item.quantity).toFixed(2));
    subtotal += item.lineTotal;
    totalItems += item.quantity;
  }
  cart.subtotal = Number(subtotal.toFixed(2));
  cart.totalItems = totalItems;
};

const getOrCreateCart = async (customerId: string) => {
  const customerObjectId = toObjectId(customerId, "customer ID");
  let cart = await CartModel.findOne({ customerId: customerObjectId });
  if (!cart) {
    cart = await CartModel.create({ customerId: customerObjectId, items: [], subtotal: 0, totalItems: 0 });
  }
  return cart;
};

const formatCart = async (cart: any) => {
  // Refresh product availability/price snapshots for display? We'll keep snapshot but also
  // return as stored. The stored values are authoritative for checkout calculation.
  return cart.toObject ? cart.toObject() : cart;
};

export const getMyCart = async (customerId: string) => {
  const cart = await getOrCreateCart(customerId);
  return formatCart(cart);
};

export const addItemToCart = async (
  customerId: string,
  productId: string,
  quantity: number
) => {
  const cart = await getOrCreateCart(customerId);
  const product = await ProductModel.findById(toObjectId(productId, "product ID")).lean();
  if (!product) throw new AppError(404, "Product not found");
  if (!product.isAvailable) throw new AppError(400, "This product is not available");
  if (product.stock < 1) throw new AppError(400, "This product is out of stock");

  // Enforce single-store cart
  if (cart.items.length > 0) {
    const existingStoreId = cart.items[0].storeId.toString();
    if (existingStoreId !== product.storeId.toString()) {
      throw new AppError(
        400,
        "Your cart contains items from another store. Please clear the cart or checkout before adding items from a different store."
      );
    }
  }

  const unitPrice = Number((product.discountedPrice ?? product.regularPrice).toFixed(2));
  const existingItem = cart.items.find((item: any) => item.productId.toString() === product._id.toString());

  const newQuantity = (existingItem?.quantity || 0) + quantity;
  if (newQuantity > product.stock) {
    throw new AppError(400, `Only ${product.stock} item(s) available in stock`);
  }

  if (existingItem) {
    existingItem.quantity = newQuantity;
    existingItem.unitPrice = unitPrice;
    existingItem.nameSnapshot = product.name;
    existingItem.imageSnapshot = product.image ?? null;
    existingItem.unitSnapshot = product.unit;
    existingItem.storeId = product.storeId as any;
  } else {
    cart.items.push({
      productId: product._id as any,
      storeId: product.storeId as any,
      quantity,
      unitPrice,
      lineTotal: Number((unitPrice * quantity).toFixed(2)),
      nameSnapshot: product.name,
      imageSnapshot: product.image ?? null,
      unitSnapshot: product.unit,
    } as any);
  }

  recalcCart(cart);
  await cart.save();
  return formatCart(cart);
};

export const increaseCartItem = async (
  customerId: string,
  productId: string,
  amount: number = 1
) => {
  const cart = await getOrCreateCart(customerId);
  const item = cart.items.find((i: any) => i.productId.toString() === productId);
  if (!item) throw new AppError(404, "Item not found in cart");

  const product = await ProductModel.findById(toObjectId(productId, "product ID")).lean();
  if (!product) throw new AppError(404, "Product not found");
  if (!product.isAvailable) throw new AppError(400, "This product is no longer available");

  const newQuantity = item.quantity + amount;
  if (newQuantity > product.stock) {
    throw new AppError(400, `Only ${product.stock} item(s) available in stock`);
  }

  item.quantity = newQuantity;
  item.unitPrice = Number((product.discountedPrice ?? product.regularPrice).toFixed(2));
  item.nameSnapshot = product.name;
  item.imageSnapshot = product.image ?? null;
  item.unitSnapshot = product.unit;

  recalcCart(cart);
  await cart.save();
  return formatCart(cart);
};

export const decreaseCartItem = async (
  customerId: string,
  productId: string,
  amount: number = 1
) => {
  const cart = await getOrCreateCart(customerId);
  const index = cart.items.findIndex((i: any) => i.productId.toString() === productId);
  if (index === -1) throw new AppError(404, "Item not found in cart");

  const item = cart.items[index] as any;
  const newQuantity = item.quantity - amount;

  if (newQuantity <= 0) {
    cart.items.splice(index, 1);
  } else {
    // refresh price snapshot
    const product = await ProductModel.findById(toObjectId(productId, "product ID")).lean();
    if (product) {
      item.unitPrice = Number((product.discountedPrice ?? product.regularPrice).toFixed(2));
      item.nameSnapshot = product.name;
      item.imageSnapshot = product.image ?? null;
      item.unitSnapshot = product.unit;
    }
    item.quantity = newQuantity;
  }

  recalcCart(cart);
  await cart.save();
  return formatCart(cart);
};

export const removeCartItem = async (customerId: string, productId: string) => {
  const cart = await getOrCreateCart(customerId);
  const before = cart.items.length;
  cart.items = cart.items.filter((i: any) => i.productId.toString() !== productId) as any;
  if (cart.items.length === before) throw new AppError(404, "Item not found in cart");

  recalcCart(cart);
  await cart.save();
  return formatCart(cart);
};

export const clearCart = async (customerId: string) => {
  const cart = await getOrCreateCart(customerId);
  cart.items = [] as any;
  recalcCart(cart);
  await cart.save();
  return formatCart(cart);
};
