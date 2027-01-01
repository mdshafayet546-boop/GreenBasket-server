import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { aiLimiter } from "../../middleware/rateLimiters.js";
import { validate } from "../../middleware/validate.js";
import { aiChatHandler } from "./ai.controller.js";
import { aiChatSchema } from "./ai.validation.js";

export const aiRouter = Router();

aiRouter.post("/chat", authenticate, aiLimiter, validate(aiChatSchema), aiChatHandler);
