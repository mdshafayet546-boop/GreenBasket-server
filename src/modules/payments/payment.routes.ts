import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  initiatePaymentHandler,
  paymentCancelHandler,
  paymentFailHandler,
  paymentIPNHandler,
  paymentSuccessHandler,
} from "./payment.controller";
import { initiatePaymentSchema } from "./payment.validation";

export const paymentRouter = Router();

paymentRouter.post(
  "/initiate",
  authenticate,
  authorize("customer"),
  validate(initiatePaymentSchema),
  initiatePaymentHandler
);

// SSLCommerz callbacks (public). Support both POST and GET for robustness.
paymentRouter.post("/success", paymentSuccessHandler);
paymentRouter.get("/success", paymentSuccessHandler);
paymentRouter.post("/fail", paymentFailHandler);
paymentRouter.get("/fail", paymentFailHandler);
paymentRouter.post("/cancel", paymentCancelHandler);
paymentRouter.get("/cancel", paymentCancelHandler);
paymentRouter.post("/ipn", paymentIPNHandler);
paymentRouter.get("/ipn", paymentIPNHandler);
