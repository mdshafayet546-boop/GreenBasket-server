import { z } from "zod";

export const initiatePaymentSchema = z.object({
  body: z.object({
    orderId: z.string().min(1, "orderId is required"),
  }),
});
