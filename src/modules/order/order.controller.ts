import type { Request, Response } from "express";
import {
  createCodOrder,
  getCustomerOrders,
  cancelCustomerOrder,
  getCustomerDashboardStats,
  getCustomerOrderPaymentStatus
} from "./order.service.js";
import { createOrderSchema, orderIdSchema } from "./order.validation.js";

type AuthRequest = Request & {
  auth?: { id: string; role: string };
};

function failure(res: Response, error: unknown) {
  const err = error as Error & { statusCode?: number };
  return res.status(err.statusCode ?? 500).json({
    success: false,
    message: err.message || "Something went wrong."
  });
}

export async function createOrderController(req: Request, res: Response) {
  try {
    const auth = (req as AuthRequest).auth;
    const parsed = createOrderSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: parsed.error.issues[0]?.message ?? "Invalid order information."
      });
    }

    const order = await createCodOrder(auth!.id, parsed.data, parsed.data.paymentMethod);
    return res.status(201).json({
      success: true,
      message: "Your order has been placed successfully.",
      data: order
    });
  } catch (error) {
    return failure(res, error);
  }
}

export async function getMyOrdersController(req: Request, res: Response) {
  try {
    const auth = (req as AuthRequest).auth;
    const orders = await getCustomerOrders(auth!.id);
    return res.status(200).json({ success: true, data: { orders } });
  } catch (error) {
    return failure(res, error);
  }
}

export async function getCustomerDashboardStatsController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthRequest).auth;
    const stats = await getCustomerDashboardStats(auth!.id);

    return res.status(200).json({
      success: true,
      data: { stats }
    });
  } catch (error) {
    return failure(res, error);
  }
}

export async function getMyOrderPaymentStatusController(
  req: Request,
  res: Response
) {
  try {
    const auth = (req as AuthRequest).auth;
    const parsedId = orderIdSchema.safeParse(req.params.id);

    if (!parsedId.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID."
      });
    }

    const order = await getCustomerOrderPaymentStatus(
      auth!.id,
      parsedId.data
    );

    return res.status(200).json({
      success: true,
      data: { order }
    });
  } catch (error) {
    return failure(res, error);
  }
}

export async function cancelOrderController(req: Request, res: Response) {
  try {
    const auth = (req as AuthRequest).auth;
    const parsedId = orderIdSchema.safeParse(req.params.id);

    if (!parsedId.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID."
      });
    }

    const order = await cancelCustomerOrder(auth!.id, parsedId.data);

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully.",
      data: order
    });
  } catch (error) {
    return failure(res, error);
  }
}
