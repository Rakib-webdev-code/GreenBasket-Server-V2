import { Router } from "express";
import healthRouter from "../modules/health/health.route.js";
import authRouter from "../modules/auth/auth.route.js";
import storeRouter from "../modules/store/store.route.js";
import categoryRouter from "../modules/category/category.route.js";
import uploadRouter from "../modules/upload/upload.route.js";
import productImageRouter from "../modules/upload/product-image.route.js";
import productRouter from "../modules/product/product.route.js";
import adminRouter from "../modules/admin/admin.route.js";
import orderRouter from "../modules/order/order.route.js";
import paymentRouter from "../modules/payment/payment.route.js";
import managerRouter from "../modules/manager/manager.route.js";
import aiRouter from "../modules/ai/ai.route.js";

import wishlistRouter from "../modules/wishlist/wishlist.route.js";
import reviewRouter from "../modules/review/review.route.js";
import couponRouter from "../modules/coupon/coupon.route.js";

const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/stores", storeRouter);
router.use("/categories", categoryRouter);
router.use("/uploads/product-image", productImageRouter);
router.use("/uploads", uploadRouter);
router.use("/products", productRouter);
router.use("/admin", adminRouter);
router.use("/orders", orderRouter);
router.use("/payments", paymentRouter);
router.use("/manager", managerRouter);
router.use("/ai", aiRouter);

router.use("/wishlist", wishlistRouter);
router.use("/reviews", reviewRouter);
router.use("/coupons", couponRouter);

export default router;
