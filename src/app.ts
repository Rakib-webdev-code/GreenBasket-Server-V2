import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import helmet from "helmet";
import apiRouter from "./routes/index.js";
import { env } from "./config/env.js";
import { ensureDatabase } from "./config/database.js";
import { getAuth } from "./modules/auth/better-auth.js";

const app = express();

const allowedOrigins = env.CLIENT_URL.split(",").map((url) =>
  url.trim()
);

// Needed behind a hosting proxy for correct client IPs (rate limiting).
app.set("trust proxy", 1);

app.use(helmet());

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true
  })
);

// Better Auth reads the raw request body, so it is mounted before express.json().
app.all("/api/v1/auth/{*path}", async (req, res, next) => {
  if (req.path === "/api/v1/auth/me" || req.path === "/api/v1/auth/profile") {
    next();
    return;
  }

  try {
    await ensureDatabase();
    await toNodeHandler(getAuth())(req, res);
  } catch (error) {
    console.error("Authentication error:", error);
    res.status(503).json({ success: false, message: "Authentication is temporarily unavailable" });
  }
});

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to GreenBasket API"
  });
});

app.use("/api/v1", async (_req, res, next) => {
  try {
    await ensureDatabase();
    next();
  } catch {
    res.status(503).json({
      success: false,
      message: "Database is temporarily unavailable"
    });
  }
}, apiRouter);

export default app;
