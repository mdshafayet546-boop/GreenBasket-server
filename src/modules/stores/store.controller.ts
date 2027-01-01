import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  assignManagerToStore,
  createStore,
  deleteStore,
  getMyStore,
  getStoreById,
  listStores,
  updateStore,
  updateStoreStatus,
} from "./store.service.js";

const asString = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v ?? "");

export const createStoreHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await createStore(req.body, req.user!.id);
  res.status(201).json(ok(store, "Store created successfully"));
});

export const getStoresHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await listStores(req.query as any);
  res.status(200).json(ok(result, "Stores fetched successfully"));
});

export const getStoreByIdHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await getStoreById(asString(req.params.id));
  res.status(200).json(ok(store, "Store fetched successfully"));
});

export const getMyStoreHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await getMyStore(
    req.user!.id,
    ((req.user as any)?.storeId?.toString?.() ?? (req.user as any)?.storeId ?? null) as string | null
  );
  res.status(200).json(ok(store, "Store fetched successfully"));
});

export const updateStoreHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await updateStore(asString(req.params.id), req.body, {
    id: req.user!.id,
    role: req.user!.role,
    storeId: (req.user as any).storeId?.toString?.() ?? (req.user as any).storeId ?? null,
  });
  res.status(200).json(ok(store, "Store updated successfully"));
});

export const deleteStoreHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await deleteStore(asString(req.params.id));
  res.status(200).json(ok(result, "Store deleted successfully"));
});

export const assignManagerHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await assignManagerToStore(asString(req.params.id), req.body.managerId);
  res.status(200).json(ok(store, "Manager assigned successfully"));
});

export const updateStoreStatusHandler = asyncHandler(async (req: Request, res: Response) => {
  const store = await updateStoreStatus(asString(req.params.id), req.body.status);
  res.status(200).json(ok(store, "Store status updated successfully"));
});
