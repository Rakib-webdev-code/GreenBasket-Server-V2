import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

const allowedOrigins = env.CLIENT_URL.split(",").map((url) =>
  url.trim().replace(/\/$/, "")
);

export const validateRequestOrigin = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const origin = req.get("origin");

  // Allow non-browser clients that do not send Origin.
  if (!origin) {
    next();
    return;
  }

  if (!allowedOrigins.includes(origin.replace(/\/$/, ""))) {
    res.status(403).json({
      success: false,
      message: "Request origin is not allowed"
    });
    return;
  }

  next();
};
