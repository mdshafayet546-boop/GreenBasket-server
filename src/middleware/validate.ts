import { NextFunction, Request, Response } from "express";
import { ZodError, ZodTypeAny } from "zod";
import { AppError } from "../utils/http.js";

type AnyZodObject = ZodTypeAny;

export const validate = (schema: AnyZodObject) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const parsed = schema.parse({
        body: req.body,
        query: req.query,
        params: req.params,
      }) as any;

      if (parsed.body !== undefined) req.body = parsed.body;
      if (parsed.query !== undefined) {
        // Express 5 exposes req.query as a getter-only property in some setups.
        try {
          (req as any).query = parsed.query;
        } catch {
          Object.defineProperty(req, "query", {
            value: parsed.query,
            configurable: true,
            enumerable: true,
            writable: true,
          });
        }
      }
      if (parsed.params !== undefined) {
        try {
          (req as any).params = parsed.params;
        } catch {
          Object.defineProperty(req, "params", {
            value: parsed.params,
            configurable: true,
            enumerable: true,
            writable: true,
          });
        }
      }

      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return next(
          new AppError(400, "Validation failed", {
            issues: error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          })
        );
      }
      return next(error);
    }
  };
};
