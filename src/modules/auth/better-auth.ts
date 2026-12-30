import { mongodbAdapter } from "@better-auth/mongo-adapter";
import bcrypt from "bcryptjs";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { User } from "../user/user.model.js";
import { sendPasswordResetEmail } from "./reset-email.js";
import { registerSchema, passwordSchema } from "./auth.validation.js";

export const AUTH_BASE_PATH = "/api/v1/auth";

const clientOrigins = env.CLIENT_URL.split(",").map((url) => url.trim().replace(/\/+$/, ""));

// The only role a visitor may ask for besides "customer". Admin is never accepted.
const requestedRole = (headers?: Headers) =>
  headers?.get("x-gb-role") === "store_manager" ? "store_manager" : "customer";

const createAuth = () =>
  betterAuth({
    appName: "GreenBasket",
    // The browser reaches this API through the client's /api/v1 proxy.
    baseURL: env.BETTER_AUTH_URL ?? clientOrigins[0]!,
    basePath: AUTH_BASE_PATH,
    secret: (env.BETTER_AUTH_SECRET ?? env.JWT_ACCESS_SECRET)!,
    trustedOrigins: clientOrigins,
    database: mongodbAdapter(mongoose.connection.getClient().db()),
    user: {
      modelName: "users",
      fields: { image: "photoURL" },
      additionalFields: {
        role: { type: "string", input: false, defaultValue: "customer" },
        managerApprovalStatus: { type: "string", input: false, required: false },
        accountStatus: { type: "string", input: false, defaultValue: "active" },
        authProvider: { type: "string", input: false, defaultValue: "credentials" },
        lastLoginAt: { type: "date", input: false, required: false }
      }
    },
    session: {
      modelName: "auth_sessions",
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google"] }
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      minPasswordLength: 6,
      maxPasswordLength: 128,
      // bcrypt keeps every password created before Better Auth working.
      password: {
        hash: (password) => bcrypt.hash(password, 12),
        verify: ({ hash, password }) => bcrypt.compare(password, hash)
      },
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        await sendPasswordResetEmail(user.email, `${clientOrigins[0]}/reset-password?token=${encodeURIComponent(token)}`);
      }
    },
    socialProviders: env.GOOGLE_CLIENT_ID
      ? { google: { clientId: env.GOOGLE_CLIENT_ID } }
      : {},
    advanced: { cookiePrefix: "gb" },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const parsed = registerSchema.safeParse(ctx.body);
          if (!parsed.success) {
            throw new APIError("BAD_REQUEST", { message: parsed.error.issues[0]?.message ?? "Validation failed" });
          }
          if (await User.exists({ email: parsed.data.email.toLowerCase() })) {
            throw new APIError("UNPROCESSABLE_ENTITY", { message: "An account with this email already exists" });
          }
        }

        if (ctx.path === "/reset-password") {
          const parsed = passwordSchema.safeParse(ctx.body?.newPassword);
          if (!parsed.success) {
            throw new APIError("BAD_REQUEST", { message: parsed.error.issues[0]?.message ?? "Invalid password" });
          }
        }

        if (ctx.path === "/request-password-reset" && (!env.RESEND_API_KEY || !env.EMAIL_FROM)) {
          throw new APIError("SERVICE_UNAVAILABLE", { message: "Password reset email is not configured on the server." });
        }
      })
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            const role = requestedRole(ctx?.headers);
            return {
              data: {
                ...user,
                role,
                ...(role === "store_manager" ? { managerApprovalStatus: "pending" } : {}),
                accountStatus: "active",
                authProvider: ctx?.path === "/sign-in/social" ? "google" : "credentials"
              }
            };
          }
        }
      },
      session: {
        create: {
          before: async (session) => {
            const user = await User.findById(session.userId);
            if (!user || user.accountStatus !== "active") {
              throw new APIError("FORBIDDEN", { message: "This account is deactivated" });
            }
            await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
          }
        }
      }
    }
  });

let instance: ReturnType<typeof createAuth> | undefined;

// Created on first use, after the database connection exists.
export const getAuth = () => (instance ??= createAuth());
