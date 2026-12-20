import type { Request, Response } from "express";
import { findOrderIdByTransactionId, initiateSslPayment, processSslCallback } from "./payment.service.js";

const getCustomerId = (req: Request) => req.auth?.id || "";

const resultUrl = (status: string, orderId: string) => {
  const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");

  if (!frontendUrl) {
    throw new Error("FRONTEND_URL is missing.");
  }

  return `${frontendUrl}/payment/result?status=${encodeURIComponent(status)}&order=${encodeURIComponent(orderId)}`;
};

export const initiateSslPaymentController = async (req: Request, res: Response) => {
  try {
    const customerId = getCustomerId(req);
    const orderId = String(req.body?.orderId || "");

    if (!customerId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    if (!/^[a-f\d]{24}$/i.test(orderId)) {
      return res.status(400).json({
        success: false,
        message: "A valid orderId is required."
      });
    }

    const data = await initiateSslPayment(orderId, customerId);

    return res.status(200).json({
      success: true,
      message: "Payment session created.",
      data
    });
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unable to initiate payment.";

    return res.status(400).json({
      success: false,
      message
    });
  }
};

const handleCallback = async (
  req: Request,
  res: Response,
  status: "success" | "fail" | "cancel"
) => {
  try {
    const result = await processSslCallback(req.body || {}, status);

    return res.redirect(resultUrl(result.result, result.orderId));
  } catch {
    const transactionId = String(req.body?.tran_id || "");
    const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");

    if (!frontendUrl) {
      return res.status(500).send("Payment result URL is not configured.");
    }

    const orderId = await findOrderIdByTransactionId(transactionId);
    const destination = orderId
      ? resultUrl("failed", orderId)
      : `${frontendUrl}/payment/result?status=failed`;

    return res.redirect(destination);
  }
};

export const sslSuccessController = (req: Request, res: Response) =>
  handleCallback(req, res, "success");

export const sslFailController = (req: Request, res: Response) =>
  handleCallback(req, res, "fail");

export const sslCancelController = (req: Request, res: Response) =>
  handleCallback(req, res, "cancel");

export const sslIpnController = async (req: Request, res: Response) => {
  try {
    const gatewayStatus = String(req.body?.status || "").toUpperCase();
    const callbackStatus = gatewayStatus === "CANCELLED"
      ? "cancel"
      : gatewayStatus === "FAILED" || gatewayStatus === "EXPIRED" ||
          gatewayStatus === "UNATTEMPTED"
        ? "fail"
        : "success";

    await processSslCallback(req.body || {}, callbackStatus);

    return res.status(200).send("IPN received.");
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "IPN validation failed.";

    return res.status(400).send(message);
  }
};
