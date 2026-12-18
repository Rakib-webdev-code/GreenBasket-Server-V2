import type { NextFunction, Request, Response } from "express";

export const authorize = (...allowedRoles: string[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({
        success: false,
        message: "Authentication required"
      });
      return;
    }

    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        success: false,
        message: "You do not have permission"
      });
      return;
    }

    if (
      req.auth.role === "store_manager" &&
      req.auth.managerApprovalStatus !== "approved"
    ) {
      res.status(403).json({
        success: false,
        message: "Store manager account is awaiting admin approval"
      });
      return;
    }

    next();
  };
