import type { Request, Response } from "express";
import * as service from "./product.service.js";

const getPagination = (req: Request) => {
  const pageValue = Number(req.query.page ?? 1);
  const limitValue = Number(req.query.limit ?? 12);

  return {
    page: Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1,
    limit:
      Number.isInteger(limitValue) && limitValue > 0
        ? Math.min(limitValue, 50)
        : 12
  };
};

const statusOf = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "statusCode" in error &&
  typeof error.statusCode === "number"
    ? error.statusCode
    : 500;

const handleError = (res: Response, error: unknown) => {
  const status = statusOf(error);

  res.status(status).json({
    success: false,
    message:
      status === 500
        ? "Something went wrong while processing products"
        : error instanceof Error
          ? error.message
          : "Request failed"
  });
};

export const listPublic = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPagination(req);

    const result = await service.listPublicProducts({
      page,
      limit,
      search: typeof req.query.search === "string" ? req.query.search : undefined,
      categoryId:
        typeof req.query.categoryId === "string"
          ? req.query.categoryId
          : undefined,
      storeId:
        typeof req.query.storeId === "string" ? req.query.storeId : undefined,
      sort: typeof req.query.sort === "string" ? req.query.sort : undefined
    });

    res.status(200).json({
      success: true,
      message: "Products retrieved successfully",
      data: result
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const getPublicById = async (req: Request, res: Response) => {
  try {
    const product = await service.getPublicProduct(req.params.id as string);
    res.status(200).json({
      success: true,
      message: "Product retrieved successfully",
      data: product
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const listMine = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPagination(req);
    const result = await service.listManagerProducts(req.auth!.id, page, limit);

    res.status(200).json({
      success: true,
      message: "Your products retrieved successfully",
      data: result
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const listAdmin = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPagination(req);
    const result = await service.listAdminProducts(page, limit);

    res.status(200).json({
      success: true,
      message: "All products retrieved successfully",
      data: result
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const create = async (req: Request, res: Response) => {
  try {
    const product = await service.createManagerProduct(req.auth!.id, req.body);
    res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const updateMine = async (req: Request, res: Response) => {
  try {
    const product = await service.updateManagerProduct(
      req.auth!.id,
      req.params.id as string,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const deleteMine = async (req: Request, res: Response) => {
  try {
    await service.deleteManagerProduct(req.auth!.id, req.params.id as string);
    res.status(200).json({
      success: true,
      message: "Product deleted successfully"
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const updateStatus = async (req: Request, res: Response) => {
  try {
    const product = await service.updateAdminProductStatus(
      req.params.id as string,
      req.body.isActive
    );

    res.status(200).json({
      success: true,
      message: "Product status updated successfully",
      data: product
    });
  } catch (error) {
    handleError(res, error);
  }
};

export const updateFeatured = async (req: Request, res: Response) => {
  try {
    const product = await service.updateAdminProductFeatured(
      req.params.id as string,
      req.body.isFeatured
    );

    res.status(200).json({
      success: true,
      message: "Product featured status updated successfully",
      data: product
    });
  } catch (error) {
    handleError(res, error);
  }
};