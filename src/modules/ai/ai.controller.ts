import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { ok } from "../../utils/http";
import { askGroceryAssistant } from "./ai.service";

export const aiChatHandler = asyncHandler(async (req: Request, res: Response) => {
  const result = await askGroceryAssistant(req.body.message);
  res.status(200).json(ok(result, "AI response generated successfully"));
});
