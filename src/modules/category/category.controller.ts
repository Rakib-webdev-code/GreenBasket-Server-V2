import type { Request, Response } from "express";
import * as categoryService from "./category.service.js";

const sendError = (res: Response, error: unknown) => {
  const err = error as Error & { statusCode?: number; code?: number };

  if (err.code === 11000) {
    res.status(409).json({
      success: false,
      message: "A category with this slug already exists"
    });
    return;
  }

  res.status(err.statusCode ?? 500).json({
    success: false,
    message: err.statusCode ? err.message : "Internal server error"
  });
};

export const create = async (req: Request, res: Response) => {
  try {
    const category = await categoryService.createCategory(req.body);

    res.status(201).json({
      success: true,
      message: "Category created successfully",
      data: category
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const list = async (_req: Request, res: Response) => {
  try {
    const categories = await categoryService.getActiveCategories();

    res.status(200).json({
      success: true,
      data: categories
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const getById = async (req: Request, res: Response) => {
  try {
    const category = await categoryService.getCategoryById(String(req.params.id));

    res.status(200).json({
      success: true,
      data: category
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const update = async (req: Request, res: Response) => {
  try {
    const category = await categoryService.updateCategory(
      String(req.params.id),
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: category
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const remove = async (req: Request, res: Response) => {
  try {
    await categoryService.deleteCategory(String(req.params.id));

    res.status(200).json({
      success: true,
      message: "Category deleted successfully"
    });
  } catch (error) {
    sendError(res, error);
  }
};
