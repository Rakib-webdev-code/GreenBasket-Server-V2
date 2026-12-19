import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import {
  initiateSslPaymentController,
  sslSuccessController,
  sslFailController,
  sslCancelController,
  sslIpnController
} from "./payment.controller.js";

const router = Router();

router.post("/sslcommerz/success", sslSuccessController);
router.post("/sslcommerz/fail", sslFailController);
router.post("/sslcommerz/cancel", sslCancelController);
router.post("/sslcommerz/ipn", sslIpnController);

router.post(
  "/sslcommerz/initiate",
  authenticate,
  authorize("customer"),
  initiateSslPaymentController
);

export default router;
