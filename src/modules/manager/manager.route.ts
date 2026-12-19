import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import * as controller from "./manager.controller.js";

const router = Router();

router.use(authenticate, authorize("store_manager"));

router.get("/stats", controller.getDashboardStats);
router.get("/orders", controller.listOrders);
router.patch(
  "/orders/:id/fulfillment",
  validateRequestOrigin,
  controller.updateFulfillment
);

export default router;