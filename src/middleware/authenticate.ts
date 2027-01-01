import { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../config/auth.js";
import { AppError } from "../utils/http.js";

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user || !session?.session) {
      return next(new AppError(401, "Authentication required"));
    }

    if ((session.user as any).isActive === false) {
      return next(new AppError(403, "Your account is deactivated. Please contact an administrator."));
    }

    req.user = session.user as any;
    req.session = session.session as any;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const optionalAuthenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (session?.user && session?.session) {
      req.user = session.user as any;
      req.session = session.session as any;
    }
    return next();
  } catch {
    return next();
  }
};
