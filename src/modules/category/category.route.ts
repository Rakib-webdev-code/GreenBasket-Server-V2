import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateBody } from "../../middlewares/validate-body.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import * as controller from "./category.controller.js";
import {
  createCategorySchema,
  updateCategorySchema
} from "./category.validation.js";

const router = Router();

router.get("/", controller.list);
router.get("/:id", controller.getById);

router.post(
  "/",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  validateBody(createCategorySchema),
  controller.create
);

router.patch(
  "/:id",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  validateBody(updateCategorySchema),
  controller.update
);

router.delete(
  "/:id",
  validateRequestOrigin,
  authenticate,
  authorize("admin"),
  controller.remove
);

export default router;
