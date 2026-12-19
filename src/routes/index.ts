import { Router } from "express";
import healthRouter from "../modules/health/health.route.js";
import authRouter from "../modules/auth/auth.route.js";
import storeRouter from "../modules/store/store.route.js";
import categoryRouter from "../modules/category/category.route.js";
import uploadRouter from "../modules/upload/upload.route.js";
import productImageRouter from "../modules/upload/product-image.route.js";
import productRouter from "../modules/product/product.route.js";
import adminRouter from "../modules/admin/admin.route.js";

const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/stores", storeRouter);
router.use("/categories", categoryRouter);
router.use("/uploads/product-image", productImageRouter);
router.use("/uploads", uploadRouter);
router.use("/products", productRouter);
router.use("/admin", adminRouter);

export default router;
