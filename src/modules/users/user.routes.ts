import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  activateManager,
  deactivateManager,
  getManagers,
  getUsers,
  login,
  me,
  register,
  updateMe,
} from "./user.controller";
import {
  listUsersQuerySchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  userIdParamSchema,
} from "./user.validation";

export const userRouter = Router();

userRouter.post("/register", validate(registerSchema), register);
userRouter.post("/login", validate(loginSchema), login);

userRouter.get("/me", authenticate, me);
userRouter.patch("/me", authenticate, validate(updateProfileSchema), updateMe);

userRouter.get("/", authenticate, authorize("admin"), validate(listUsersQuerySchema), getUsers);
userRouter.get(
  "/managers",
  authenticate,
  authorize("admin"),
  validate(listUsersQuerySchema),
  getManagers
);
userRouter.patch(
  "/managers/:id/activate",
  authenticate,
  authorize("admin"),
  validate(userIdParamSchema),
  activateManager
);
userRouter.patch(
  "/managers/:id/deactivate",
  authenticate,
  authorize("admin"),
  validate(userIdParamSchema),
  deactivateManager
);
