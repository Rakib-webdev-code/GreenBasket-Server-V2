import mongoose from "mongoose";

// Gives users created before Better Auth their "account" records, so existing
// passwords and Google links keep working. Safe to run any number of times.
export const migrateLegacyAccounts = async (): Promise<void> => {
  const db = mongoose.connection.getClient().db();
  const users = await db
    .collection("users")
    .find({ $or: [{ passwordHash: { $type: "string" } }, { googleId: { $type: "string" } }] })
    .project({ passwordHash: 1, googleId: 1 })
    .toArray();

  const operations = users.flatMap((user) => {
    const now = new Date();
    const records = [
      user.passwordHash && { providerId: "credential", accountId: String(user._id), extra: { password: user.passwordHash } },
      user.googleId && { providerId: "google", accountId: String(user.googleId), extra: {} }
    ].filter(Boolean) as { providerId: string; accountId: string; extra: object }[];

    return records.map(({ providerId, accountId, extra }) => ({
      updateOne: {
        filter: { userId: user._id, providerId },
        update: { $setOnInsert: { userId: user._id, providerId, accountId, ...extra, createdAt: now, updatedAt: now } },
        upsert: true
      }
    }));
  });

  if (operations.length) await db.collection("account").bulkWrite(operations);
};
