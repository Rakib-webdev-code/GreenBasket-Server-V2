import type { NextFunction, Request, Response } from "express";

type ValidationSchema = {
  safeParse: (input: unknown) =>
    | { success: true; data: unknown }
    | {
        success: false;
        error: {
          issues: Array<{ path: PropertyKey[]; message: string }>;
        };
      };
};

export const validateBody = (schema: ValidationSchema) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message
        }))
      });
      return;
    }

    req.body = result.data;
    next();
  };
