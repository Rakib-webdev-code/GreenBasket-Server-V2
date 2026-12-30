import type { Request, Response } from "express";
import { getCurrentUser, updateCurrentUser } from "./auth.service.js";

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
