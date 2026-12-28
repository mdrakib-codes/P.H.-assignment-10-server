import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import { env } from "./env.js";

export const betterAuthMongoClient = env.MONGODB_URI
  ? new MongoClient(env.MONGODB_URI)
  : null;

export async function connectDatabase(): Promise<void> {
  if (!env.MONGODB_URI) {
    console.warn("MONGODB_URI is not set; database-backed routes will return 503.");
    return;
  }

  try {
    await mongoose.connect(env.MONGODB_URI);
    await betterAuthMongoClient?.connect();
  } catch (error) {
    await Promise.allSettled([
      mongoose.disconnect(),
      ...(betterAuthMongoClient ? [betterAuthMongoClient.close()] : []),
    ]);
    throw error;
  }
  console.info("Connected to MongoDB.");
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
