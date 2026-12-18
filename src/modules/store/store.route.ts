import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateBody } from "../../middlewares/validate-body.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import * as controller from "./store.controller.js";
import {
  createStoreSchema,
  updateStoreSchema,
  updateStoreStatusSchema
} from "./store.validation.js";

const router = Router();

router.get("/", controller.listPublic);

router.get(
  "/admin/all",
  authenticate,
  authorize("admin"),
  controller.listAdmin
);

router.get(
  "/me",
  authenticate,
  authorize("store_manager"),
  controller.getMine
);

router.get("/:id", controller.getPublicById);

router.post(
  "/",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  validateBody(createStoreSchema),
  controller.create
);

router.patch(
  "/:id/status",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  validateBody(updateStoreStatusSchema),
  controller.updateStatus
);

router.patch(
  "/:id",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  validateBody(updateStoreSchema),
  controller.updateMine
);

export default router;
