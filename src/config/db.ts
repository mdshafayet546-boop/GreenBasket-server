import mongoose from "mongoose";
import { env } from "./env.js";

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  // eslint-disable-next-line no-var
  var __mongooseCache: MongooseCache | undefined;
}

const globalCache = globalThis as typeof globalThis & {
  __mongooseCache?: MongooseCache;
};

const cache: MongooseCache = globalCache.__mongooseCache ?? {
  conn: null,
  promise: null,
};

globalCache.__mongooseCache = cache;

export const connectDatabase = async (): Promise<typeof mongoose> => {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    mongoose.set("strictQuery", true);

    cache.promise = mongoose
      .connect(env.MONGODB_URI, {
        autoIndex: env.NODE_ENV !== "production",
        // Keep the pool small for serverless while allowing bursty traffic.
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((conn) => {
        cache.conn = conn;
        return conn;
      })
      .catch((error) => {
        cache.promise = null;
        cache.conn = null;
        throw error;
      });
  }

  return cache.promise;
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
    cache.conn = null;
    cache.promise = null;
  }
};
