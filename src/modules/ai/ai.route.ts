import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { validateBody } from "../../middlewares/validate-body.js";
import { chatSchema } from "./ai.validation.js";
import { chat } from "./ai.controller.js";

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many assistant requests. Please try again shortly."
  }
});

router.post("/chat", chatLimiter, validateBody(chatSchema), chat);

export default router;
