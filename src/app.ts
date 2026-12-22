import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import apiRouter from "./routes/index.js";
import { env } from "./config/env.js";
import { ensureDatabase } from "./config/database.js";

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

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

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
