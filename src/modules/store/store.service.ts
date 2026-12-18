import mongoose from "mongoose";
import { Store } from "./store.model.js";
import { User } from "../user/user.model.js";
import type {
  CreateStoreInput,
  UpdateStoreInput
} from "./store.validation.js";
import type { StoreStatus } from "./store.model.js";

const createError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

export const createStore = async (
  managerId: string,
  input: CreateStoreInput
) => {
  const existingStore = await Store.findOne({ managerId });

  if (existingStore) {
    throw createError("You already have a registered store", 409);
  }

  return Store.create({
    ...input,
    managerId: new mongoose.Types.ObjectId(managerId),
    status: "pending"
  });
};

export const getActiveStores = async (
  page: number,
  limit: number
) => {
  const filter = { status: "active" as StoreStatus };

  const [stores, total] = await Promise.all([
    Store.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Store.countDocuments(filter)
  ]);

  return {
    stores,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const getActiveStoreById = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid store ID", 400);
  }

  const store = await Store.findOne({
    _id: id,
    status: "active"
  }).lean();

  if (!store) {
    throw createError("Store not found", 404);
  }

  return store;
};

export const getManagerStore = async (managerId: string) => {
  const store = await Store.findOne({ managerId }).lean();

  if (!store) {
    throw createError("You do not have a registered store", 404);
  }

  return store;
};

export const getAllStores = async (
  page: number,
  limit: number,
  status?: StoreStatus
) => {
  const filter = status ? { status } : {};

  const [stores, total] = await Promise.all([
    Store.find(filter)
      .populate("managerId", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Store.countDocuments(filter)
  ]);

  return {
    stores,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const updateManagerStore = async (
  storeId: string,
  managerId: string,
  input: UpdateStoreInput
) => {
  if (!mongoose.isValidObjectId(storeId)) {
    throw createError("Invalid store ID", 400);
  }

  const store = await Store.findOneAndUpdate(
    {
      _id: storeId,
      managerId
    },
    { $set: input },
    { new: true, runValidators: true }
  );

  if (!store) {
    throw createError("Store not found or access denied", 404);
  }

  return store;
};

export const updateStoreStatus = async (
  storeId: string,
  status: "active" | "inactive"
) => {
  if (!mongoose.isValidObjectId(storeId)) {
    throw createError("Invalid store ID", 400);
  }

  const existingStore = await Store.findById(storeId);

  if (!existingStore) {
    throw createError("Store not found", 404);
  }

  if (status === "active") {
    const manager = await User.findOne({
      _id: existingStore.managerId,
      role: "store_manager",
      accountStatus: "active",
      managerApprovalStatus: "approved"
    }).select("_id");

    if (!manager) {
      throw createError(
        "Store manager must have an active account and approved status",
        409
      );
    }
  }

  existingStore.status = status;
  await existingStore.save();

  return existingStore;
};
