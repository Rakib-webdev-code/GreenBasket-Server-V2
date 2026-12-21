import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middlewares/authenticate.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import {
  googleLogin,
  forgotPassword,
  resetPassword,
  login,
  logout,
  me,
  refresh,
  register,
  updateProfile
} from "./auth.controller.js";

const router = Router();

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { success: false, message: "Too many password reset attempts. Please try again later." }
});

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", passwordResetLimiter, forgotPassword);
router.post("/reset-password", passwordResetLimiter, resetPassword);
router.post("/google", googleLogin);
router.post("/refresh", validateRequestOrigin, refresh);
router.post("/logout", validateRequestOrigin, logout);
router.get("/me", authenticate, me);
router.patch("/profile", validateRequestOrigin, authenticate, updateProfile);

export default router;