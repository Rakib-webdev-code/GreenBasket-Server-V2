import { Types } from "mongoose";
import { User } from "../user/user.model.js";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
  role: string;
  managerApprovalStatus?: string;
  accountStatus: string;
  authProvider: string;
  emailVerified: boolean;
}

const toSafeUser = (user: {
  _id: Types.ObjectId;
  name: string;
  email: string;
  photoURL?: string;
  role: string;
  managerApprovalStatus?: string;
  accountStatus: string;
  authProvider: string;
  emailVerified: boolean;
}): SafeUser => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  role: user.role,
  ...(user.managerApprovalStatus
    ? { managerApprovalStatus: user.managerApprovalStatus }
    : {}),
  accountStatus: user.accountStatus,
  authProvider: user.authProvider,
  emailVerified: user.emailVerified
});

export const getCurrentUser = async (
  userId: string
): Promise<SafeUser | null> => {
  const user = await User.findById(userId);
  return user ? toSafeUser(user) : null;
};

export const updateCurrentUser = async (
  userId: string,
  input: { name?: string; photoURL?: string }
): Promise<SafeUser | null> => {
  const user = await User.findById(userId);

  if (!user || user.accountStatus !== "active") {
    return null;
  }

  if (input.name !== undefined) {
    user.name = input.name;
  }

  if (input.photoURL !== undefined) {
    user.photoURL = input.photoURL || undefined;
  }

  await user.save();

  return toSafeUser(user);
};
