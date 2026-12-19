import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import {
  googleLogin,
  login,
  logout,
  me,
  refresh,
  register,
  updateProfile
} from "./auth.controller.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.post("/google", googleLogin);
router.post("/refresh", validateRequestOrigin, refresh);
router.post("/logout", validateRequestOrigin, logout);
router.get("/me", authenticate, me);
router.patch("/profile", validateRequestOrigin, authenticate, updateProfile);

export default router;