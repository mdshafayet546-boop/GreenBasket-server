import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { aiLimiter } from "../../middleware/rateLimiters";
import { validate } from "../../middleware/validate";
import { aiChatHandler } from "./ai.controller";
import { aiChatSchema } from "./ai.validation";

export const aiRouter = Router();

aiRouter.post("/chat", authenticate, aiLimiter, validate(aiChatSchema), aiChatHandler);
