import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import apiRouter from "./routes/index.js";
import { env } from "./config/env.js";

const app = express();

const allowedOrigins = env.CLIENT_URL.split(",").map((url) =>
  url.trim()
);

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

app.use("/api/v1", apiRouter);

export default app;
