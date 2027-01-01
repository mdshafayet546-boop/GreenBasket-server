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

type CallbackStatus = "success" | "fail" | "cancel";

const statusPathMap: Record<CallbackStatus, string> = {
  success: "/payment/success",
  fail: "/payment/fail",
  cancel: "/payment/cancel",
};

const wantsJson = (req: Request) => {
  const accept = String(req.headers.accept || "");
  return accept.includes("application/json") || req.query.format === "json";
};

const getPayload = (req: Request) => ({ ...(req.query as any), ...(req.body as any) });

const getTrimmed = (value: unknown) => {
  if (typeof value !== "string") return "";
  return value.trim();
};

const buildFrontendRedirect = (
  status: CallbackStatus,
  opts?: { orderId?: string; tranId?: string; reason?: string }
) => {
  const clientUrl = env.CLIENT_URL || "http://localhost:3000";
  const url = new URL(clientUrl);
  url.pathname = statusPathMap[status];
  if (opts?.orderId) url.searchParams.set("orderId", opts.orderId);
  if (opts?.tranId) url.searchParams.set("tranId", opts.tranId);
  if (opts?.reason) url.searchParams.set("reason", opts.reason);
  return url.toString();
};

const redirectOrJson = (req: Request, res: Response, status: CallbackStatus, data: any) => {
  if (wantsJson(req)) {
    return res.status(200).json(ok(data, `Payment ${status}`));
  }

  const orderId = data?.order?._id?.toString?.() || data?.order?._id || "";
  const tranId = data?.transaction?.tranId || "";
  return res.redirect(buildFrontendRedirect(status, { orderId: String(orderId || ""), tranId: String(tranId || "") }));
};

const handleInvalidCallback = (
  req: Request,
  res: Response,
  status: CallbackStatus,
  reason: string,
  message: string
) => {
  if (wantsJson(req)) {
    return res.status(400).json({ success: false, message, data: { reason } });
  }
  return res.redirect(buildFrontendRedirect(status, { reason }));
};

export const initiatePaymentHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await initiateSSLCommerzPayment(req.body.orderId, req.user!.id);
  res.status(200).json(ok(result, "Payment initialized successfully"));
});

export const paymentSuccessHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = getPayload(req);
  const tranId = getTrimmed(payload?.tran_id);
  const valId = getTrimmed(payload?.val_id);

  // Manual/invalid hits must not mutate state or throw 500s.
  if (!tranId || !valId) {
    return handleInvalidCallback(
      req,
      res,
      "fail",
      "missing_callback_params",
      "Invalid payment callback: tran_id and val_id are required"
    );
  }

  try {
    const result = await handleSSLCommerzSuccess(payload);
    return redirectOrJson(req, res, "success", result);
  } catch (error) {
    // For browser redirects, avoid leaking a 500 page for gateway/user callback issues.
    if (!wantsJson(req)) {
      console.error("[payments] success callback failed", { tranId, message: (error as any)?.message });
      return res.redirect(buildFrontendRedirect("fail", { tranId, reason: "verification_failed" }));
    }
    throw error;
  }
});

export const paymentFailHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = getPayload(req);
  const tranId = getTrimmed(payload?.tran_id);

  if (!tranId) {
    return handleInvalidCallback(req, res, "fail", "missing_callback_params", "Invalid payment callback: tran_id is required");
  }

  try {
    const result = await handleSSLCommerzFail(payload);
    return redirectOrJson(req, res, "fail", result);
  } catch (error) {
    if (!wantsJson(req)) {
      console.error("[payments] fail callback failed", { tranId, message: (error as any)?.message });
      return res.redirect(buildFrontendRedirect("fail", { tranId, reason: "callback_error" }));
    }
    throw error;
  }
});

export const paymentCancelHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = getPayload(req);
  const tranId = getTrimmed(payload?.tran_id);

  // A manually opened cancel URL has no tran_id; do not treat it as a real cancellation.
  if (!tranId) {
    return handleInvalidCallback(req, res, "cancel", "missing_callback_params", "Invalid payment callback: tran_id is required");
  }

  try {
    const result = await handleSSLCommerzCancel(payload);
    return redirectOrJson(req, res, "cancel", result);
  } catch (error) {
    if (!wantsJson(req)) {
      console.error("[payments] cancel callback failed", { tranId, message: (error as any)?.message });
      return res.redirect(buildFrontendRedirect("cancel", { tranId, reason: "callback_error" }));
    }
    throw error;
  }
});

export const paymentIPNHandler = asyncHandler(async (req: Request, res: Response) => {
  const payload = getPayload(req);
  const tranId = getTrimmed(payload?.tran_id);

  if (!tranId) {
    return res.status(400).json({ success: false, message: "Invalid IPN: tran_id is required" });
  }

  const result = await handleSSLCommerzIPN(payload);
  res.status(200).json(ok(result, "IPN processed"));
});
