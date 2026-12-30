import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  BACKEND_URL: z.string().url().optional(),
  CLIENT_URL: z.string().default("http://localhost:3000"),
  DELIVERY_FEE_BDT: z.coerce.number().min(0).default(60),
  FREE_DELIVERY_THRESHOLD_BDT: z.coerce.number().min(0).default(1500),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().email().optional().or(z.literal("")),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters").optional(),
  BETTER_AUTH_URL: z.string().url().optional().or(z.literal("").transform(() => undefined)),
  // Older deployments already have this value; it is used only if BETTER_AUTH_SECRET is missing.
  JWT_ACCESS_SECRET: z.string().min(32).optional().or(z.literal("").transform(() => undefined)),
  GOOGLE_CLIENT_ID: z.string().min(1).optional().or(z.literal("")),
  GEMINI_API_KEY: z.string().min(1).optional().or(z.literal("")),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional()
});

const parsedEnv = envSchema
  .refine((value) => value.BETTER_AUTH_SECRET || value.JWT_ACCESS_SECRET, {
    message: "BETTER_AUTH_SECRET is required (at least 32 characters)",
    path: ["BETTER_AUTH_SECRET"]
  })
  .safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");

  for (const issue of parsedEnv.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }

  process.exit(1);
}

export const env = parsedEnv.data;
