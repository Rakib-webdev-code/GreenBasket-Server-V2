import { createHash } from "node:crypto";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { env } from "../../config/env.js";

export interface TokenPayload extends JwtPayload {
  sub: string;
  sid: string;
}

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const createAccessToken = (
  userId: string,
  sessionId: string
): string =>
  jwt.sign(
    { sub: userId, sid: sessionId },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "7d" }
  );

export const createRefreshToken = (
  userId: string,
  sessionId: string,
  expiresAt: Date
): string => {
  const remainingSeconds = Math.floor(
    (expiresAt.getTime() - Date.now()) / 1000
  );

  return jwt.sign(
    { sub: userId, sid: sessionId },
    env.JWT_REFRESH_SECRET,
    { expiresIn: Math.max(1, remainingSeconds) }
  );
};

const verifyToken = (
  token: string,
  secret: string
): TokenPayload => {
  try {
    const payload = jwt.verify(token, secret);

    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string"
    ) {
      throw new Error("Invalid token payload");
    }

    return payload as TokenPayload;
  } catch {
    throw Object.assign(
      new Error("Invalid or expired token"),
      { statusCode: 401 }
    );
  }
};

export const verifyAccessToken = (token: string): TokenPayload =>
  verifyToken(token, env.JWT_ACCESS_SECRET);

export const verifyRefreshToken = (token: string): TokenPayload =>
  verifyToken(token, env.JWT_REFRESH_SECRET);
