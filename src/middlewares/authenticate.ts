import { fromNodeHeaders } from "better-auth/node";
import type { NextFunction, Request, Response } from "express";
import { getAuth } from "../modules/auth/better-auth.js";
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
    const session = await getAuth().api.getSession({
      headers: fromNodeHeaders(req.headers)
    });

    if (!session) {
      res.status(401).json({ success: false, message: "Authentication required" });
      return;
    }

    // Role and status are read fresh, so admin changes apply immediately.
    const user = await User.findById(session.user.id);

    if (!user || user.accountStatus !== "active") {
      res.status(401).json({ success: false, message: "Account is unavailable" });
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
    res.status(401).json({ success: false, message: "Invalid or expired session" });
  }
};
