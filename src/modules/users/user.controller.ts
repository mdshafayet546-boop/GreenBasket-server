import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import {
  getCurrentUser,
  listManagers,
  listUsers,
  loginUser,
  registerUser,
  setManagerActivation,
  updateCurrentUserProfile,
} from "./user.service.js";

const pipeAuthResponse = async (authResponse: globalThis.Response, res: Response) => {
  authResponse.headers.forEach((value, key) => {
    if (key.toLowerCase() === "content-length") return;
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });

  const getSetCookie = (authResponse.headers as any).getSetCookie?.bind(authResponse.headers);
  if (getSetCookie) {
    const cookies = getSetCookie();
    if (cookies?.length) {
      res.setHeader("set-cookie", cookies);
    }
  } else {
    const setCookie = authResponse.headers.get("set-cookie");
    if (setCookie) res.setHeader("set-cookie", setCookie);
  }

  const contentType = authResponse.headers.get("content-type") || "";
  const status = authResponse.status;

  if (contentType.includes("application/json")) {
    const data = (await authResponse.json()) as any;
    return res.status(status).json({
      success: status >= 200 && status < 300,
      message:
        status >= 200 && status < 300
          ? "Success"
          : data?.message || "Authentication failed",
      data,
    });
  }

  const text = await authResponse.text();
  return res.status(status).send(text);
};

const asString = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? value[0] : (value ?? "");

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = (await registerUser(req.body, req.headers as any)) as globalThis.Response;
  return pipeAuthResponse(result, res);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = (await loginUser(req.body, req.headers as any)) as globalThis.Response;
  return pipeAuthResponse(result, res);
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await getCurrentUser(req.user!.id);
  res.status(200).json(ok(user, "Current user fetched successfully"));
});

export const updateMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await updateCurrentUserProfile(req.user!.id, req.body);
  res.status(200).json(ok(user, "Profile updated successfully"));
});

export const getUsers = asyncHandler(async (req: Request, res: Response) => {
  const result = await listUsers(req.query as any);
  res.status(200).json(ok(result, "Users fetched successfully"));
});

export const getManagers = asyncHandler(async (req: Request, res: Response) => {
  const result = await listManagers(req.query as any);
  res.status(200).json(ok(result, "Managers fetched successfully"));
});

export const activateManager = asyncHandler(async (req: Request, res: Response) => {
  const manager = await setManagerActivation(asString(req.params.id), true);
  res.status(200).json(ok(manager, "Manager activated successfully"));
});

export const deactivateManager = asyncHandler(async (req: Request, res: Response) => {
  const manager = await setManagerActivation(asString(req.params.id), false);
  res.status(200).json(ok(manager, "Manager deactivated successfully"));
});
