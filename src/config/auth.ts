import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError } from "better-auth/api";
import { env } from "./env";
import { getMongoClient, getMongoDb } from "./db";

export type UserRole = "admin" | "store_manager" | "customer";

const allowedRegistrationRoles: UserRole[] = ["store_manager", "customer"];

let authInstance: any = null;

export const initAuth = () => {
  if (authInstance) return authInstance;

  const db = getMongoDb();
  const client = getMongoClient();

  const socialProviders: Record<string, unknown> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    socialProviders.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    };
  }

  authInstance = betterAuth({
    appName: "GreenBasket",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.trustedOrigins,
    database: mongodbAdapter(db as any, { client: client as any }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      maxPasswordLength: 128,
      autoSignIn: true,
      requireEmailVerification: false,
      resetPasswordTokenExpiresIn: 60 * 60,
    },
    socialProviders: socialProviders as any,
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "customer",
          input: true,
        },
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        address: {
          type: "string",
          required: false,
          input: true,
        },
        isActive: {
          type: "boolean",
          required: false,
          defaultValue: true,
          input: false,
        },
        storeId: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60,
      },
    },
    advanced: {
      defaultCookieAttributes: {
        sameSite: env.isProduction ? "none" : "lax",
        secure: env.isProduction,
        httpOnly: true,
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user: any) => {
            const role = (user.role as UserRole | undefined) ?? "customer";

            if (!allowedRegistrationRoles.includes(role)) {
              throw new APIError("BAD_REQUEST", {
                message:
                  "Public admin registration is not allowed. Only customer and store manager accounts can be registered.",
              });
            }

            return {
              data: {
                ...user,
                role,
                isActive: role === "store_manager" ? (user.isActive ?? true) : true,
              },
            };
          },
        },
      },
    },
  } as any);

  return authInstance;
};

export const getAuth = () => {
  if (!authInstance) {
    throw new Error("Auth is not initialized. Connect to the database first.");
  }
  return authInstance;
};

export type Auth = typeof authInstance;
