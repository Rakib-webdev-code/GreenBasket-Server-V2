import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import {
  createOrderController,
  getMyOrdersController,
  cancelOrderController
} from "./order.controller.js";

const router = Router();

router.use(authenticate, authorize("customer"));
router.post("/", createOrderController);
router.get("/me", getMyOrdersController);
router.patch("/:id/cancel", cancelOrderController);

export default router;
