import { Router } from "express";
import { userRouter } from "../modules/users/user.routes";
import { storeRouter } from "../modules/stores/store.routes";
import { categoryRouter } from "../modules/categories/category.routes";
import { productRouter } from "../modules/products/product.routes";
import { cartRouter } from "../modules/cart/cart.routes";
import { orderRouter } from "../modules/orders/order.routes";
import { paymentRouter } from "../modules/payments/payment.routes";
import { dashboardRouter } from "../modules/dashboard/dashboard.routes";
import { aiRouter } from "../modules/ai/ai.routes";

export const apiRouter = Router();

apiRouter.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "GreenBasket API v1",
    data: {
      health: "/health",
      auth: "/api/auth",
      resources: [
        "/api/users",
        "/api/stores",
        "/api/categories",
        "/api/products",
        "/api/cart",
        "/api/orders",
        "/api/payments",
        "/api/dashboard",
        "/api/ai",
      ],
    },
  });
});

apiRouter.use("/users", userRouter);
apiRouter.use("/stores", storeRouter);
apiRouter.use("/categories", categoryRouter);
apiRouter.use("/products", productRouter);
apiRouter.use("/cart", cartRouter);
apiRouter.use("/orders", orderRouter);
apiRouter.use("/payments", paymentRouter);
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/ai", aiRouter);
