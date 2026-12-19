import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import {
  adminOverview,
  listManagers,
  approveOrRejectManager,
  changeManagerAccountStatus
} from "./admin.controller.js";

const router = Router();

router.use(authenticate, authorize("admin"));

router.get("/overview", adminOverview);
router.get("/managers", listManagers);

router.patch(
  "/managers/:id/approval",
  validateRequestOrigin,
  approveOrRejectManager
);

router.patch(
  "/managers/:id/status",
  validateRequestOrigin,
  changeManagerAccountStatus
);

export default router;