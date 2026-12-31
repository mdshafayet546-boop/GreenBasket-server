import { z } from "zod";

export const aiChatSchema = z.object({
  body: z.object({
    message: z.string().trim().min(1, "Message is required").max(1000, "Message is too long"),
  }),
});
