import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import { me, updateProfile } from "./auth.controller.js";

// Sign up, sign in, Google, sign out and password reset are served by Better Auth
// (see better-auth.ts). Only GreenBasket's own profile endpoints live here.
const router = Router();

router.get("/me", authenticate, me);
router.patch("/profile", validateRequestOrigin, authenticate, updateProfile);

export default router;
