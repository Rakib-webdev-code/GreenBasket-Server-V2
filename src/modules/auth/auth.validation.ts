import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string()
    .min(6, "Password must be at least 6 characters")
    .max(128)
    .regex(/[a-z]/, "Password must contain a lowercase letter")
    .regex(/[A-Z]/, "Password must contain an uppercase letter"),
  role: z.enum(["customer", "store_manager"]).default("customer"),
  photoURL: z.string().trim().url().optional().or(z.literal(""))
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128)
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;


export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(254)
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string()
    .min(6, "Password must be at least 6 characters")
    .max(128)
    .regex(/[a-z]/, "Password must contain a lowercase letter")
    .regex(/[A-Z]/, "Password must contain an uppercase letter")
});
