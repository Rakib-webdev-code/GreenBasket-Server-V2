import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { env } from "../../config/env.js";
import { Types } from "mongoose";
import { User } from "../user/user.model.js";
import { Session } from "./session.model.js";
import {
  createAccessToken,
  createRefreshToken,
  hashToken,
  verifyRefreshToken
} from "./auth.utils.js";
import type { LoginInput, RegisterInput } from "./auth.validation.js";

const SESSION_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
  role: string;
  managerApprovalStatus?: string;
  accountStatus: string;
  authProvider: string;
  emailVerified: boolean;
}

const toSafeUser = (user: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  photoURL?: string;
  role: string;
  managerApprovalStatus?: string;
  accountStatus: string;
  authProvider: string;
  emailVerified: boolean;
}): SafeUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  role: user.role,
  ...(user.managerApprovalStatus
    ? { managerApprovalStatus: user.managerApprovalStatus }
    : {}),
  accountStatus: user.accountStatus,
  authProvider: user.authProvider,
  emailVerified: user.emailVerified
});

const createSession = async (
  userId: Types.ObjectId,
  userAgent?: string
): Promise<AuthTokens> => {
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

  const session = await Session.create({
    userId,
    refreshTokenHash: "pending",
    expiresAt,
    revokedAt: null,
    ...(userAgent ? { userAgent } : {})
  });

  const refreshToken = createRefreshToken(
    userId.toString(),
    session._id.toString(),
    expiresAt
  );

  session.refreshTokenHash = hashToken(refreshToken);
  await session.save();

  return {
    accessToken: createAccessToken(
      userId.toString(),
      session._id.toString()
    ),
    refreshToken,
    refreshExpiresAt: expiresAt
  };
};

export const registerUser = async (
  input: RegisterInput,
  userAgent?: string
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  const email = input.email.toLowerCase();

  const existingUser = await User.findOne({ email }).select("_id");

  if (existingUser) {
    throw Object.assign(
      new Error("An account with this email already exists"),
      { statusCode: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  try {
    const user = await User.create({
      name: input.name,
      email,
      passwordHash,
      ...(input.photoURL ? { photoURL: input.photoURL } : {}),
      role: input.role,
      ...(input.role === "store_manager"
        ? { managerApprovalStatus: "pending" as const }
        : {}),
      accountStatus: "active",
      authProvider: "credentials",
      emailVerified: false
    });

    const tokens = await createSession(user._id, userAgent);

    return {
      user: toSafeUser(user),
      tokens
    };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw Object.assign(
        new Error("An account with this email already exists"),
        { statusCode: 409 }
      );
    }

    throw error;
  }
};

export const loginUser = async (
  input: LoginInput,
  userAgent?: string
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  const user = await User.findOne({
    email: input.email.toLowerCase()
  }).select("+passwordHash");

  if (
    !user ||
    !user.passwordHash ||
    !(await bcrypt.compare(input.password, user.passwordHash))
  ) {
    throw Object.assign(new Error("Invalid email or password"), {
      statusCode: 401
    });
  }

  if (user.accountStatus !== "active") {
    throw Object.assign(new Error("This account is deactivated"), {
      statusCode: 403
    });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await createSession(user._id, userAgent);

  return {
    user: toSafeUser(user),
    tokens
  };
};

export const refreshSession = async (
  refreshToken: string
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  const payload = verifyRefreshToken(refreshToken);

  if (
    !Types.ObjectId.isValid(payload.sub) ||
    !Types.ObjectId.isValid(payload.sid)
  ) {
    throw Object.assign(new Error("Invalid refresh token"), {
      statusCode: 401
    });
  }

  const now = new Date();

  const session = await Session.findOne({
    _id: payload.sid,
    userId: payload.sub,
    revokedAt: null,
    expiresAt: { $gt: now }
  }).select("+refreshTokenHash");

  if (
    !session ||
    session.refreshTokenHash !== hashToken(refreshToken)
  ) {
    throw Object.assign(
      new Error("Refresh session is invalid or expired"),
      { statusCode: 401 }
    );
  }

  const user = await User.findById(payload.sub);

  if (!user || user.accountStatus !== "active") {
    session.revokedAt = now;
    await session.save();

    throw Object.assign(new Error("Account is unavailable"), {
      statusCode: 403
    });
  }

  const nextRefreshToken = createRefreshToken(
    user._id.toString(),
    session._id.toString(),
    session.expiresAt
  );

  const rotatedSession = await Session.findOneAndUpdate(
    {
      _id: session._id,
      refreshTokenHash: hashToken(refreshToken),
      revokedAt: null,
      expiresAt: { $gt: now }
    },
    {
      $set: {
        refreshTokenHash: hashToken(nextRefreshToken),
        lastUsedAt: now
      }
    },
    { new: true }
  );

  if (!rotatedSession) {
    throw Object.assign(
      new Error("Refresh token has already been used"),
      { statusCode: 401 }
    );
  }

  return {
    user: toSafeUser(user),
    tokens: {
      accessToken: createAccessToken(
        user._id.toString(),
        session._id.toString()
      ),
      refreshToken: nextRefreshToken,
      refreshExpiresAt: session.expiresAt
    }
  };
};

export const getCurrentUser = async (
  userId: string
): Promise<SafeUser | null> => {
  const user = await User.findById(userId);
  return user ? toSafeUser(user) : null;
};

export const revokeSession = async (
  refreshToken?: string
): Promise<void> => {
  if (!refreshToken) return;

  try {
    const payload = verifyRefreshToken(refreshToken);

    if (!Types.ObjectId.isValid(payload.sid)) return;

    await Session.updateOne(
      {
        _id: payload.sid,
        userId: payload.sub,
        refreshTokenHash: hashToken(refreshToken),
        revokedAt: null
      },
      { $set: { revokedAt: new Date() } }
    );
  } catch {
    // Logout remains safe when the refresh token is missing or invalid.
  }
};


export const updateCurrentUser = async (
  userId: string,
  input: { name?: string; photoURL?: string }
): Promise<SafeUser | null> => {
  const user = await User.findById(userId);

  if (!user || user.accountStatus !== "active") {
    return null;
  }

  if (input.name !== undefined) {
    user.name = input.name;
  }

  if (input.photoURL !== undefined) {
    user.photoURL = input.photoURL || undefined;
  }

  await user.save();

  return toSafeUser(user);
};

// Google Identity Services: verify the ID token before creating a session.
export const googleLoginUser = async (
  credential: string,
  userAgent?: string,
  requestedRole: "customer" | "store_manager" = "customer"
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw Object.assign(new Error("Google authentication is not configured"), {
      statusCode: 503
    });
  }

  let payload;

  try {
    const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: env.GOOGLE_CLIENT_ID
    });

    payload = ticket.getPayload();
  } catch {
    throw Object.assign(new Error("Invalid Google credential"), {
      statusCode: 401
    });
  }

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    payload.email_verified !== true
  ) {
    throw Object.assign(new Error("Google email must be verified"), {
      statusCode: 401
    });
  }

  const email = payload.email.toLowerCase();
  let user = await User.findOne({ googleId: payload.sub });

  if (user && user.email !== email) {
    throw Object.assign(new Error("Google account identity mismatch"), {
      statusCode: 401
    });
  }

  if (!user) {
    user = await User.findOne({ email });

    if (user) {
      if (user.googleId && user.googleId !== payload.sub) {
        throw Object.assign(new Error("This email is linked to another Google account"), {
          statusCode: 409
        });
      }

      user.googleId = payload.sub;
      user.emailVerified = true;

      if (!user.photoURL && payload.picture) {
        user.photoURL = payload.picture;
      }

      await user.save();
    } else {
      try {
        user = await User.create({
          name: payload.name?.trim() || email.split("@")[0],
          email,
          googleId: payload.sub,
          ...(payload.picture ? { photoURL: payload.picture } : {}),
          role: requestedRole,
          ...(requestedRole === "store_manager"
            ? { managerApprovalStatus: "pending" as const }
            : {}),
          accountStatus: "active",
          authProvider: "google",
          emailVerified: true
        });
      } catch (error) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 11000
        ) {
          user = await User.findOne({
            $or: [{ googleId: payload.sub }, { email }]
          });

          if (!user || user.email !== email ||
              (user.googleId && user.googleId !== payload.sub)) {
            throw Object.assign(new Error("Google account could not be linked"), {
              statusCode: 409
            });
          }

          user.googleId = payload.sub;
          user.emailVerified = true;
          await user.save();
        } else {
          throw error;
        }
      }
    }
  }

  if (!user || user.accountStatus !== "active") {
    throw Object.assign(new Error("This account is unavailable"), {
      statusCode: 403
    });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await createSession(user._id, userAgent);

  return {
    user: toSafeUser(user),
    tokens
  };
};

export const requestPasswordReset = async (emailInput: string): Promise<void> => {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw Object.assign(new Error("Password reset email is not configured on the server."), {
      statusCode: 503
    });
  }

  const user = await User.findOne({ email: emailInput.toLowerCase() });
  if (!user || user.authProvider === "google") return;

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = expiresAt;
  await user.save();

  const frontendUrl = env.CLIENT_URL.replace(/\/+$/, "");
  const resetUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [user.email],
      subject: "Reset your GreenBasket password",
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto"><h2>Reset your GreenBasket password</h2><p>We received a request to reset your password. This link expires in 30 minutes.</p><p><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#24583d;color:#fff;text-decoration:none;border-radius:8px">Reset password</a></p><p>If you did not request this, you can ignore this email.</p></div>`
    }),
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();
    throw Object.assign(new Error("Password reset email could not be sent. Please try again later."), {
      statusCode: 502
    });
  }
};

export const resetUserPassword = async (
  token: string,
  newPassword: string
): Promise<void> => {
  const tokenHash = hashToken(token);
  const passwordHash = await bcrypt.hash(newPassword, 12);

  const user = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
      accountStatus: "active"
    },
    {
      $set: { passwordHash },
      $unset: {
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1
      }
    },
    { new: true }
  );

  if (!user) {
    throw Object.assign(new Error("This password reset link is invalid or expired."), {
      statusCode: 400
    });
  }

  await Session.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
};