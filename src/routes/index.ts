import { Router } from "express";
import healthRouter from "../modules/health/health.route.js";
import authRouter from "../modules/auth/auth.route.js";
import storeRouter from "../modules/store/store.route.js";
import categoryRouter from "../modules/category/category.route.js";

const router = Router();

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/stores", storeRouter);
router.use("/categories", categoryRouter);

export default router;
