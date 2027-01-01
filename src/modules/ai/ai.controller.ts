import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { ok } from "../../utils/http.js";
import { askGroceryAssistant } from "./ai.service.js";

export const aiChatHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await askGroceryAssistant(req.body.message);
  res.status(200).json(ok(result, "AI response generated successfully"));
});
