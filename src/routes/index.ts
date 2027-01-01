import { Router } from "express";
import { userRouter } from "../modules/users/user.routes.js";
import { storeRouter } from "../modules/stores/store.routes.js";
import { categoryRouter } from "../modules/categories/category.routes.js";
import { productRouter } from "../modules/products/product.routes.js";
import { cartRouter } from "../modules/cart/cart.routes.js";
import { orderRouter } from "../modules/orders/order.routes.js";
import { paymentRouter } from "../modules/payments/payment.routes.js";
import { dashboardRouter } from "../modules/dashboard/dashboard.routes.js";
import { aiRouter } from "../modules/ai/ai.routes.js";
import { wishlistRouter } from "../modules/wishlist/wishlist.routes.js";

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
        "/api/wishlist",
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
apiRouter.use("/wishlist", wishlistRouter);
