import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import {
  createOrderController,
  getMyOrdersController,
  cancelOrderController,
  getCustomerDashboardStatsController,
  getMyOrderPaymentStatusController
} from "./order.controller.js";

const router = Router();

router.use(authenticate, authorize("customer"));

router.post("/", createOrderController);
router.get("/me", getMyOrdersController);
router.get("/stats", getCustomerDashboardStatsController);
router.get("/:id/payment-status", getMyOrderPaymentStatusController);
router.patch("/:id/cancel", cancelOrderController);

export default router;