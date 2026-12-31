import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ok } from "../../utils/http";
import { uploadImageBuffer } from "../../utils/cloudinaryUpload";
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct,
} from "./product.service";

const asString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "");

const maybeUploadImage = async (req: Request) => {
  if (!req.file) return undefined;
  const uploaded = await uploadImageBuffer(req.file.buffer, "greenbasket/products");
  return uploaded.url;
};

const actorFromReq = (req: Request) => ({
  id: req.user!.id,
  role: req.user!.role,
  storeId: ((req.user as any)?.storeId?.toString?.() ?? (req.user as any)?.storeId ?? null) as
    | string
    | null,
});

export const createProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const imageUrl = await maybeUploadImage(req);
  const payload = { ...req.body };
  if (imageUrl) payload.image = imageUrl;

  const product = await createProduct(payload, actorFromReq(req));
  res.status(201).json(ok(product, "Product created successfully"));
});

export const getProductsHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await listProducts(req.query as any);
  res.status(200).json(ok(result, "Products fetched successfully"));
});

export const getProductByIdHandler = asyncHandler(async (req: Request, res: Response) => {
  const product = await getProductById(asString(req.params.id));
  res.status(200).json(ok(product, "Product fetched successfully"));
});

export const updateProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const imageUrl = await maybeUploadImage(req);
  const payload = { ...req.body };
  if (imageUrl) payload.image = imageUrl;

  const product = await updateProduct(asString(req.params.id), payload, actorFromReq(req));
  res.status(200).json(ok(product, "Product updated successfully"));
});

export const deleteProductHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await deleteProduct(asString(req.params.id), actorFromReq(req));
  res.status(200).json(ok(result, "Product deleted successfully"));
});
