import mongoose from "mongoose";
import { User } from "../user/user.model.js";
import { Session } from "../auth/session.model.js";
import { Store } from "../store/store.model.js";
import { Product } from "../product/product.model.js";

class AdminServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "AdminServiceError";
    this.statusCode = statusCode;
  }
}

function validateManagerId(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AdminServiceError("Invalid manager ID", 400);
  }
}

export async function getAdminOverview() {
  const [
    totalCustomers,
    totalManagers,
    pendingManagers,
    approvedManagers,
    rejectedManagers,
    activeManagers,
    deactivatedManagers,
    totalStores,
    pendingStores,
    activeStores,
    totalProducts,
    activeProducts
  ] = await Promise.all([
    User.countDocuments({ role: "customer" }),
    User.countDocuments({ role: "store_manager" }),
    User.countDocuments({ role: "store_manager", managerApprovalStatus: "pending" }),
    User.countDocuments({ role: "store_manager", managerApprovalStatus: "approved" }),
    User.countDocuments({ role: "store_manager", managerApprovalStatus: "rejected" }),
    User.countDocuments({ role: "store_manager", accountStatus: "active" }),
    User.countDocuments({ role: "store_manager", accountStatus: "deactivated" }),
    Store.countDocuments({}),
    Store.countDocuments({ status: "pending" }),
    Store.countDocuments({ status: "active" }),
    Product.countDocuments({}),
    Product.countDocuments({ isActive: true })
  ]);

  return {
    users: {
      customers: totalCustomers,
      managers: totalManagers
    },
    managers: {
      pending: pendingManagers,
      approved: approvedManagers,
      rejected: rejectedManagers,
      activeAccounts: activeManagers,
      deactivatedAccounts: deactivatedManagers
    },
    stores: {
      total: totalStores,
      pending: pendingStores,
      active: activeStores
    },
    products: {
      total: totalProducts,
      active: activeProducts
    }
  };
}

export async function getManagers(input: {
  status?: "pending" | "approved" | "rejected";
  page: number;
  limit: number;
}) {
  const filter: Record<string, unknown> = {
    role: "store_manager"
  };

  if (input.status) {
    filter.managerApprovalStatus = input.status;
  }

  const skip = (input.page - 1) * input.limit;

  const [managers, total] = await Promise.all([
    User.find(filter)
      .select("name email photoURL role managerApprovalStatus accountStatus authProvider emailVerified createdAt lastLoginAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(input.limit)
      .lean(),
    User.countDocuments(filter)
  ]);

  return {
    managers,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit)
    }
  };
}

export async function updateManagerApproval(
  managerId: string,
  status: "approved" | "rejected"
) {
  validateManagerId(managerId);

  const manager = await User.findOne({
    _id: managerId,
    role: "store_manager"
  });

  if (!manager) {
    throw new AdminServiceError("Store Manager not found", 404);
  }

  manager.managerApprovalStatus = status;
  await manager.save();

  if (status === "rejected") {
    await Store.updateMany(
      { managerId: manager._id },
      { $set: { status: "inactive" } }
    );
  }

  return {
    id: manager._id,
    name: manager.name,
    email: manager.email,
    managerApprovalStatus: manager.managerApprovalStatus,
    accountStatus: manager.accountStatus
  };
}

export async function updateManagerAccountStatus(
  managerId: string,
  accountStatus: "active" | "deactivated"
) {
  validateManagerId(managerId);

  const manager = await User.findOne({
    _id: managerId,
    role: "store_manager"
  });

  if (!manager) {
    throw new AdminServiceError("Store Manager not found", 404);
  }

  manager.accountStatus = accountStatus;
  await manager.save();

  let revokedSessions = 0;

  if (accountStatus === "deactivated") {
    const result = await Session.updateMany(
      { userId: manager._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    revokedSessions = result.modifiedCount;

    await Store.updateMany(
      { managerId: manager._id },
      { $set: { status: "inactive" } }
    );
  }

  return {
    id: manager._id,
    name: manager.name,
    email: manager.email,
    accountStatus: manager.accountStatus,
    managerApprovalStatus: manager.managerApprovalStatus,
    revokedSessions
  };
}