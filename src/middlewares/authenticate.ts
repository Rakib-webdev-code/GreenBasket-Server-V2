import type { NextFunction, Request, Response } from "express";
import { Session } from "../modules/auth/session.model.js";
import { verifyAccessToken } from "../modules/auth/auth.utils.js";
import { User } from "../modules/user/user.model.js";

export interface AuthenticatedUser {
  id: string;
  role: string;
  managerApprovalStatus?: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedUser;
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const accessToken = req.cookies?.gb_access;

    if (!accessToken) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    const payload = verifyAccessToken(accessToken);

    const session = await Session.findOne({
      _id: payload.sid,
      userId: payload.sub,
      revokedAt: null,
      expiresAt: { $gt: new Date() }
    });

    if (!session) {
      res.status(401).json({
        success: false,
        message: "Session is invalid or expired"
      });
      return;
    }

    const user = await User.findById(payload.sub);

    if (!user || user.accountStatus !== "active") {
      res.status(401).json({
        success: false,
        message: "Account is unavailable"
      });
      return;
    }

    req.auth = {
      id: user._id.toString(),
      role: user.role,
      ...(user.managerApprovalStatus
        ? { managerApprovalStatus: user.managerApprovalStatus }
        : {})
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token"
    });
  }
};
