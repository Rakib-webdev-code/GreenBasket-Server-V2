import { z } from "zod";

export const passwordSchema = z.string()
  .min(6, "Password must be at least 6 characters")
  .max(128)
  .regex(/[a-z]/, "Password must contain a lowercase letter")
  .regex(/[A-Z]/, "Password must contain an uppercase letter");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email().max(254),
  password: passwordSchema,
  image: z.string().trim().url().optional().or(z.literal(""))
});
