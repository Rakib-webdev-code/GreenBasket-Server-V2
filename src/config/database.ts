import mongoose from "mongoose";
import { env } from "./env.js";

export const connectDatabase = async (): Promise<void> => {
  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    });

    console.log(`MongoDB connected: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};

let connection: Promise<void> | null = null;

// Serverless hosts (Vercel) may import the app without running server.ts.
export const ensureDatabase = (): Promise<void> => {
  if (mongoose.connection.readyState === 1) return Promise.resolve();

  connection ??= connectDatabase().finally(() => {
    connection = null;
  });

  return connection;
};
