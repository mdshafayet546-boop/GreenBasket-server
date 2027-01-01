import cors from "cors";
import express from "express";
import * as helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { getAuth } from "./config/auth.js";
import { apiLimiter } from "./middleware/rateLimiters.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { apiRouter } from "./routes/index.js";

export const createApp = () => {
  const app = express();

  app.set("trust proxy", 1);

  // Helmet 8 ESM/CJS type declarations resolve inconsistently across TS build environments (Vercel).
  // Use the runtime default export with an explicit callable type (no `any`).
  const helmetMiddleware = helmet.default as unknown as (options?: {
    crossOriginResourcePolicy?: { policy: "cross-origin" | "same-origin" | "same-site" };
  }) => express.RequestHandler;

  app.use(
    helmetMiddleware({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow non-browser clients (no origin) and configured origins
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Cookie"],
    })
  );

  // Better Auth handler (must be before express.json())
  app.all("/api/auth/*splat", toNodeHandler(getAuth()));

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use(apiLimiter);

  app.get("/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "GreenBasket API is healthy",
      data: {
        status: "ok",
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get("/", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "GreenBasket API is running",
      data: {
        name: "GreenBasket API",
        version: "1.0.0",
        docs: "/api",
      },
    });
  });

  app.use("/api", apiRouter);
  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
