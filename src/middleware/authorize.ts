import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/http.js";
import { UserRole } from "../config/auth.js";

export const authorize = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const user = req.user;

    if (!user) {
      return next(new AppError(401, "Authentication required"));
    }

    if (!roles.includes(user.role as UserRole)) {
      return next(new AppError(403, "You do not have permission to perform this action"));
    }

    return next();
  };
};
