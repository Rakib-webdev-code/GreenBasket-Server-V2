import type { Request, Response } from "express";
import {
  getAdminAnalytics,
  getAdminTransactions
} from "./admin.analytics.service.js";

const allowedStatuses = ["pending", "paid", "failed", "refunded"] as const;
const allowedMethods = ["cod", "sslcommerz"] as const;

export const adminAnalyticsController = async (_req: Request, res: Response) => {
  try {
    const data = await getAdminAnalytics();

    return res.status(200).json({
      success: true,
      data
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to load admin analytics."
    });
  }
};

export const adminTransactionsController = async (req: Request, res: Response) => {
  try {
    const pageValue = Number(req.query.page ?? 1);
    const limitValue = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(pageValue) ||
      pageValue < 1 ||
      !Number.isInteger(limitValue) ||
      limitValue < 1 ||
      limitValue > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination values."
      });
    }

    const statusValue = req.query.status
      ? String(req.query.status)
      : undefined;

    const methodValue = req.query.method
      ? String(req.query.method)
      : undefined;

    if (
      statusValue &&
      !allowedStatuses.includes(statusValue as typeof allowedStatuses[number])
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment status filter."
      });
    }

    if (
      methodValue &&
      !allowedMethods.includes(methodValue as typeof allowedMethods[number])
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method filter."
      });
    }

    const data = await getAdminTransactions({
      page: pageValue,
      limit: limitValue,
      status: statusValue as typeof allowedStatuses[number] | undefined,
      method: methodValue as typeof allowedMethods[number] | undefined,
      search: req.query.search ? String(req.query.search) : undefined
    });

    return res.status(200).json({
      success: true,
      data
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Unable to load payment transactions."
    });
  }
};