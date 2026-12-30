import mongoose from "mongoose";
import { env } from "./env.js";
import { migrateLegacyAccounts } from "../modules/auth/migrate-accounts.js";

export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    });

    console.log(`MongoDB connected: ${mongoose.connection.name}`);
    await migrateLegacyAccounts();
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};

let connection: Promise<void> | null = null;
let ready = false;

// Serverless hosts (Vercel) may import the app without running server.ts.
export const ensureDatabase = (): Promise<void> => {
  if (ready && mongoose.connection.readyState === 1) return Promise.resolve();

  connection ??= (mongoose.connection.readyState === 1 ? migrateLegacyAccounts() : connectDatabase())
    .then(() => {
      ready = true;
    })
    .finally(() => {
      connection = null;
    });

  return connection;
};
