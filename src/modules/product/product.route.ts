import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateBody } from "../../middlewares/validate-body.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import * as controller from "./product.controller.js";
import {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  updateProductFeaturedSchema
} from "./product.validation.js";

const router = Router();

router.get("/", controller.listPublic);

router.get(
  "/admin/all",
  authenticate,
  authorize("admin"),
  controller.listAdmin
);

router.get(
  "/mine",
  authenticate,
  authorize("store_manager"),
  controller.listMine
);

router.get("/:id", controller.getPublicById);

router.post(
  "/",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  validateBody(createProductSchema),
  controller.create
);

router.patch(
  "/:id/status",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  validateBody(updateProductStatusSchema),
  controller.updateStatus
);

router.patch(
  "/:id/featured",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  validateBody(updateProductFeaturedSchema),
  controller.updateFeatured
);

router.patch(
  "/:id",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  validateBody(updateProductSchema),
  controller.updateMine
);

router.delete(
  "/:id",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  controller.deleteMine
);

export default router;