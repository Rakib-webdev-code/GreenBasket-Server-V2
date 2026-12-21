import mongoose from "mongoose";

export const USER_ROLES = ["admin", "store_manager", "customer"] as const;
export const MANAGER_APPROVAL_STATUSES = ["pending", "approved", "rejected"] as const;
export const ACCOUNT_STATUSES = ["active", "deactivated"] as const;
export const AUTH_PROVIDERS = ["credentials", "google"] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type ManagerApprovalStatus =
  (typeof MANAGER_APPROVAL_STATUSES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

export interface IUser {
  name: string;
  email: string;
  googleId?: string;
  passwordHash?: string;
  photoURL?: string;
  role: UserRole;
  managerApprovalStatus?: ManagerApprovalStatus;
  accountStatus: AccountStatus;
  authProvider: AuthProvider;
  emailVerified: boolean;
  lastLoginAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new mongoose.Schema<IUser>(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true
    },
    passwordHash: {
      type: String,
      select: false
    },
    photoURL: {
      type: String,
      trim: true
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: "customer"
    },
    managerApprovalStatus: {
      type: String,
      enum: MANAGER_APPROVAL_STATUSES,
      default: undefined
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: "active"
    },
    authProvider: {
      type: String,
      enum: AUTH_PROVIDERS,
      required: true,
      default: "credentials"
    },
    emailVerified: {
      type: Boolean,
      default: false
    },
    lastLoginAt: {
      type: Date
    },
    passwordResetTokenHash: {
      type: String,
      select: false
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Supports the admin user-filtering queries defined in database-design.md.
userSchema.index({ role: 1, accountStatus: 1 });

export const User =
  mongoose.models.User || mongoose.model<IUser>("User", userSchema, "users");
