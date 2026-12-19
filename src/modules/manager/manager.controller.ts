import type { Request, Response } from "express";
import * as managerService from "./manager.service.js";

function sendError(res: Response, error: unknown) {
  const err = error as Error & { statusCode?: number };

  res.status(err.statusCode ?? 500).json({
    success: false,
    message: err.statusCode ? err.message : "Internal server error"
  });
}

function getPagination(req: Request) {
  const pageValue = Number(req.query.page);
  const limitValue = Number(req.query.limit);

  return {
    page: Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1,
    limit: Number.isInteger(limitValue) && limitValue > 0
      ? Math.min(limitValue, 50)
      : 10
  };
}

export async function getDashboardStats(req: Request, res: Response) {
  try {
    const stats = await managerService.getManagerDashboardStats(req.auth!.id);

    res.status(200).json({
      success: true,
      data: { stats }
    });
  } catch (error) {
    sendError(res, error);
  }
}

export async function listOrders(req: Request, res: Response) {
  try {
    const { page, limit } = getPagination(req);
    const result = await managerService.getManagerOrders(
      req.auth!.id,
      page,
      limit
    );

    res.status(200).json({
      success: true,
      data: { orders: result.orders },
      meta: result.meta
    });
  } catch (error) {
    sendError(res, error);
  }
}

export async function updateFulfillment(req: Request, res: Response) {
  try {
    const status = req.body?.status;

    if (typeof status !== "string") {
      res.status(400).json({
        success: false,
        message: "A fulfillment status is required."
      });
      return;
    }

    const result = await managerService.updateManagerFulfillment(
      req.auth!.id,
      String(req.params.id),
      status
    );

    res.status(200).json({
      success: true,
      message: "Store order status updated successfully.",
      data: { order: result }
    });
  } catch (error) {
    sendError(res, error);
  }
}