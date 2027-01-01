import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
  initiatePaymentHandler,
  paymentCancelHandler,
  paymentFailHandler,
  paymentIPNHandler,
  paymentSuccessHandler,
} from "./payment.controller.js";
import { initiatePaymentSchema } from "./payment.validation.js";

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
