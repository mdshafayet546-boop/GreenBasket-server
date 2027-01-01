import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { AppError } from "../utils/http.js";

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  let statusCode = 500;
  let message = "Internal server error";
  let details: unknown;
  let retryAfterSeconds: number | undefined;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    details = err.details;
    retryAfterSeconds = err.retryAfterSeconds;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed";
    details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Database validation failed";
    details = Object.values(err.errors).map((e) => e.message);
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as any).code === 11000
  ) {
    statusCode = 409;
    const key = Object.keys((err as any).keyValue || {})[0];
    message = key ? `${key} already exists` : "Duplicate value";
  } else if (err instanceof Error) {
    message = env.isProduction ? "Internal server error" : err.message;
    if (!env.isProduction) {
      details = err.stack;
    }
  }

  if (statusCode >= 500) {
    console.error("[ERROR]", err);
  }

  const payload: Record<string, unknown> = {
    success: false,
    message,
  };

  if (details !== undefined && (!env.isProduction || statusCode < 500)) {
    payload.details = details;
  }

  if (retryAfterSeconds !== undefined && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    const seconds = Math.ceil(retryAfterSeconds);
    res.set("Retry-After", String(seconds));
    payload.retryAfterSeconds = seconds;
  }

  res.status(statusCode).json(payload);
};
