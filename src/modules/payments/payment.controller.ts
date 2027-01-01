import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import { env } from "../../config/env.js";
import {
  handleSSLCommerzCancel,
  handleSSLCommerzFail,
  handleSSLCommerzIPN,
  handleSSLCommerzSuccess,
  initiateSSLCommerzPayment,
} from "./payment.service.js";

const redirectOrJson = (req: Request, res: Response, status: "success" | "fail" | "cancel", data: any) => {
  const accept = String(req.headers.accept || "");
  const wantsJson = accept.includes("application/json") || req.query.format === "json";

  if (wantsJson) {
    return res.status(200).json(ok(data, `Payment ${status}`));
  }

  const clientUrl = env.CLIENT_URL || "http://localhost:3000";
  const orderId = data?.order?._id?.toString?.() || data?.order?._id || "";
  const tranId = data?.transaction?.tranId || "";
  const statusPathMap: Record<typeof status, string> = {
    success: "/payment/success",
    fail: "/payment/fail",
    cancel: "/payment/cancel",
  };
  const url = new URL(clientUrl);
  url.pathname = statusPathMap[status];
  if (orderId) url.searchParams.set("orderId", String(orderId));
  if (tranId) url.searchParams.set("tranId", String(tranId));
  return res.redirect(url.toString());
};

export const initiatePaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await initiateSSLCommerzPayment(req.body.orderId, req.user!.id);
  res.status(200).json(ok(result, "Payment initialized successfully"));
});

export const paymentSuccessHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = { ...(req.query as any), ...(req.body as any) };
  const result = await handleSSLCommerzSuccess(payload);
  return redirectOrJson(req, res, "success", result);
});

export const paymentFailHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = { ...(req.query as any), ...(req.body as any) };
  const result = await handleSSLCommerzFail(payload);
  return redirectOrJson(req, res, "fail", result);
});

export const paymentCancelHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = { ...(req.query as any), ...(req.body as any) };
  const result = await handleSSLCommerzCancel(payload);
  return redirectOrJson(req, res, "cancel", result);
});

export const paymentIPNHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = { ...(req.query as any), ...(req.body as any) };
  const result = await handleSSLCommerzIPN(payload);
  res.status(200).json(ok(result, "IPN processed"));
});
