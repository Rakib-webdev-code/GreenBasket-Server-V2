import type { Request, Response } from "express";
import {
  getCurrentUser,
  googleLoginUser,
  loginUser,
  refreshSession,
  registerUser,
  revokeSession,
  updateCurrentUser,
  requestPasswordReset,
  resetUserPassword
} from "./auth.service.js";
import { forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema } from "./auth.validation.js";
import { env } from "../../config/env.js";

const ACCESS_COOKIE = "gb_access";
const REFRESH_COOKIE = "gb_refresh";
const ACCESS_COOKIE_PATH = "/api/v1";
const REFRESH_COOKIE_PATH = "/api/v1/auth";

const isProduction = env.NODE_ENV === "production";

const setAuthCookies = (
  res: Response,
  tokens: {
    accessToken: string;
    refreshToken: string;
    refreshExpiresAt: Date;
  }
): void => {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: ACCESS_COOKIE_PATH,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.cookie(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: REFRESH_COOKIE_PATH,
    maxAge: Math.max(
      0,
      tokens.refreshExpiresAt.getTime() - Date.now()
    )
  });
};

const clearAuthCookies = (res: Response): void => {
  res.clearCookie(ACCESS_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: ACCESS_COOKIE_PATH
  });

  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: REFRESH_COOKIE_PATH
  });
};

const sendError = (res: Response, error: unknown): void => {
  const candidate = error as {
    statusCode?: number;
    message?: string;
  };

  const status = candidate.statusCode ?? 500;

  res.status(status).json({
    success: false,
    message:
      status === 500
        ? "An unexpected server error occurred"
        : candidate.message ?? "Request failed"
  });
};

export const register = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = registerSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });
      return;
    }

    const result = await registerUser(
      parsed.data,
      req.get("user-agent")
    );

    // No cookies here: the user signs in from the login page after registering.
    res.status(201).json({
      success: true,
      message:
        result.user.role === "store_manager"
          ? "Registration successful. Your manager account is pending admin approval."
          : "Registration successful",
      data: { user: result.user }
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const login = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });
      return;
    }

    const result = await loginUser(
      parsed.data,
      req.get("user-agent")
    );

    setAuthCookies(res, result.tokens);

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: { user: result.user }
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const refresh = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];

    if (!refreshToken) {
      res.status(401).json({
        success: false,
        message: "Refresh token is required"
      });
      return;
    }

    const result = await refreshSession(refreshToken);

    setAuthCookies(res, result.tokens);

    res.status(200).json({
      success: true,
      message: "Session refreshed",
      data: { user: result.user }
    });
  } catch (error) {
    clearAuthCookies(res);
    sendError(res, error);
  }
};

export const logout = async (
  req: Request,
  res: Response
): Promise<void> => {
  await revokeSession(req.cookies?.[REFRESH_COOKIE]);
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: "Logout successful"
  });
};

export const me = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const user = await getCurrentUser(req.auth.id);

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found"
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: { user }
    });
  } catch (error) {
    sendError(res, error);
  }
};


export const updateProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const { updateProfileSchema } = await import("./profile.validation.js");
    const parsed = updateProfileSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid profile information",
        errors: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });
      return;
    }

    const user = await updateCurrentUser(req.auth.id, parsed.data);

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found"
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { user }
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const googleLogin = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const credential =
      typeof req.body?.credential === "string"
        ? req.body.credential.trim()
        : "";

    if (!credential || credential.length > 10000) {
      res.status(400).json({
        success: false,
        message: "A valid Google credential is required"
      });
      return;
    }

    const result = await googleLoginUser(
      credential,
      req.get("user-agent"),
      req.body?.role === "store_manager" ? "store_manager" : "customer"
    );

    setAuthCookies(res, result.tokens);

    res.status(200).json({
      success: true,
      message: "Google login successful",
      data: { user: result.user }
    });
  } catch (error) {
    sendError(res, error);
  }
};


export const forgotPassword = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = forgotPasswordSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Enter a valid email address."
      });
      return;
    }

    await requestPasswordReset(parsed.data.email);

    res.status(200).json({
      success: true,
      message: "If an eligible account exists, a password reset email has been sent."
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const resetPassword = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters and include uppercase and lowercase letters."
      });
      return;
    }

    await resetUserPassword(parsed.data.token, parsed.data.password);

    res.status(200).json({
      success: true,
      message: "Password updated successfully. Please sign in again."
    });
  } catch (error) {
    sendError(res, error);
  }
};