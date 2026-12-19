import type { Request, Response } from "express";
import {
  managerListQuerySchema,
  managerApprovalSchema,
  managerAccountStatusSchema
} from "./admin.validation.js";
import {
  getAdminOverview,
  getManagers,
  updateManagerApproval,
  updateManagerAccountStatus
} from "./admin.service.js";

function sendFailure(res: Response, error: unknown) {
  const knownError = error as Error & { statusCode?: number };

  if (knownError.statusCode) {
    return res.status(knownError.statusCode).json({
      success: false,
      message: knownError.message
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error"
  });
}

export async function adminOverview(_req: Request, res: Response) {
  try {
    const data = await getAdminOverview();
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return sendFailure(res, error);
  }
}

export async function listManagers(req: Request, res: Response) {
  try {
    const parsed = managerListQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid manager filters",
        errors: parsed.error.flatten()
      });
    }

    const data = await getManagers(parsed.data);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return sendFailure(res, error);
  }
}

export async function approveOrRejectManager(req: Request, res: Response) {
  try {
    const parsed = managerApprovalSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid approval status",
        errors: parsed.error.flatten()
      });
    }

    const data = await updateManagerApproval(
      req.params.id as string,
      parsed.data.status
    );

    return res.status(200).json({
      success: true,
      message: `Manager ${parsed.data.status} successfully`,
      data
    });
  } catch (error) {
    return sendFailure(res, error);
  }
}

export async function changeManagerAccountStatus(req: Request, res: Response) {
  try {
    const parsed = managerAccountStatusSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid account status",
        errors: parsed.error.flatten()
      });
    }

    const data = await updateManagerAccountStatus(
      req.params.id as string,
      parsed.data.accountStatus
    );

    return res.status(200).json({
      success: true,
      message: "Manager account status updated",
      data
    });
  } catch (error) {
    return sendFailure(res, error);
  }
}