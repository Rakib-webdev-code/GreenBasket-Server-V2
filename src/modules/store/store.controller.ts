import type { Request, Response } from "express";
import * as storeService from "./store.service.js";
import type { StoreStatus } from "./store.model.js";

const sendError = (res: Response, error: unknown) => {
  const err = error as Error & { statusCode?: number; code?: number };

  if (err.code === 11000) {
    res.status(409).json({
      success: false,
      message: "A store is already registered for this manager"
    });
    return;
  }

  res.status(err.statusCode ?? 500).json({
    success: false,
    message: err.statusCode ? err.message : "Internal server error"
  });
};

const getPagination = (req: Request) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  return { page, limit };
};

export const create = async (req: Request, res: Response) => {
  try {
    const store = await storeService.createStore(
      req.auth!.id,
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Store submitted for admin approval",
      data: store
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const listPublic = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPagination(req);
    const result = await storeService.getActiveStores(page, limit);

    res.status(200).json({
      success: true,
      data: result.stores,
      meta: result.meta
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const getPublicById = async (req: Request, res: Response) => {
  try {
    const store = await storeService.getActiveStoreById(String(req.params.id));

    res.status(200).json({
      success: true,
      data: store
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const getMine = async (req: Request, res: Response) => {
  try {
    const store = await storeService.getManagerStore(req.auth!.id);

    res.status(200).json({
      success: true,
      data: store
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const listAdmin = async (req: Request, res: Response) => {
  try {
    const { page, limit } = getPagination(req);
    const status = req.query.status;

    if (
      status !== undefined &&
      !["pending", "active", "inactive"].includes(String(status))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid store status filter"
      });
      return;
    }

    const result = await storeService.getAllStores(
      page,
      limit,
      status as StoreStatus | undefined
    );

    res.status(200).json({
      success: true,
      data: result.stores,
      meta: result.meta
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const updateMine = async (req: Request, res: Response) => {
  try {
    const store = await storeService.updateManagerStore(
      String(req.params.id),
      req.auth!.id,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Store updated successfully",
      data: store
    });
  } catch (error) {
    sendError(res, error);
  }
};

export const updateStatus = async (req: Request, res: Response) => {
  try {
    const store = await storeService.updateStoreStatus(
      String(req.params.id),
      req.body.status
    );

    res.status(200).json({
      success: true,
      message: "Store status updated successfully",
      data: store
    });
  } catch (error) {
    sendError(res, error);
  }
};
