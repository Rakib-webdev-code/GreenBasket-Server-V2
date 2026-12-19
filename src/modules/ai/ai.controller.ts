import type { Request, Response } from "express";
import { chatWithAssistant } from "./ai.service.js";

export const chat = async (req: Request, res: Response) => {
  try {
    const result = await chatWithAssistant(req.body.message);

    res.status(200).json({
      success: true,
      message: "Assistant response generated successfully",
      data: result
    });
  } catch (error) {
    const status =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      typeof error.statusCode === "number"
        ? error.statusCode
        : 500;

    res.status(status).json({
      success: false,
      message:
        status === 500
          ? "The grocery assistant encountered an unexpected error."
          : error instanceof Error
            ? error.message
            : "Assistant request failed"
    });
  }
};