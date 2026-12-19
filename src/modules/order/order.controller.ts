import type { Request, Response } from "express";
import {
  createCodOrder,
  getCustomerOrders,
  cancelCustomerOrder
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

    const order = await createCodOrder(auth!.id, parsed.data);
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

export async function cancelOrderController(req: Request, res: Response) {
  try {
    const auth = (req as AuthRequest).auth;
    const parsedId = orderIdSchema.safeParse(req.params.id);

    if (!parsedId.success) {
      return res.status(400).json({ success: false, message: "Invalid order ID." });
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
