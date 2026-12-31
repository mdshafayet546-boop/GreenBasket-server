import mongoose from "mongoose";
import { env } from "./env";

let isConnected = false;

export const connectDatabase = async (): Promise<typeof mongoose> => {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose;
  }

  mongoose.set("strictQuery", true);

  await mongoose.connect(env.MONGODB_URI, {
    autoIndex: env.NODE_ENV !== "production",
  });

  isConnected = true;
  return mongoose;
};

export const getMongoClient = () => {
  const client = mongoose.connection.getClient();
  return client;
};

export const getMongoDb = () => {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error("MongoDB is not connected yet");
  }
  return db;
};

export const disconnectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
  }
};
