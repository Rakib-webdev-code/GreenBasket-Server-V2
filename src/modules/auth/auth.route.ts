import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import {
  login,
  logout,
  me,
  refresh,
  register
} from "./auth.controller.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/refresh", validateRequestOrigin, refresh);
router.post("/logout", validateRequestOrigin, logout);
router.get("/me", authenticate, me);

export default router;
