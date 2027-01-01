import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const resolveNodeEnv = () => {
  // Vercel production deployments must report production even if NODE_ENV is misconfigured.
  if (process.env.VERCEL_ENV === "production") return "production";
  return process.env.NODE_ENV;
};

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

  BETTER_AUTH_SECRET: z.string().min(16, "BETTER_AUTH_SECRET is required"),
  BETTER_AUTH_URL: z.string().url("BETTER_AUTH_URL must be a valid URL"),
  BETTER_AUTH_TRUSTED_ORIGINS: z.string().optional().default(""),

  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),

  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().optional().default("gemini-3.5-flash-lite"),

  SSLCOMMERZ_STORE_ID: z.string().optional().default(""),
  SSLCOMMERZ_STORE_PASSWORD: z.string().optional().default(""),
  SSLCOMMERZ_IS_LIVE: z
    .enum(["true", "false"])
    .optional()
    .default("false"),
  SSLCOMMERZ_SUCCESS_URL: z.string().optional().default(""),
  SSLCOMMERZ_FAIL_URL: z.string().optional().default(""),
  SSLCOMMERZ_CANCEL_URL: z.string().optional().default(""),
  SSLCOMMERZ_IPN_URL: z.string().optional().default(""),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),

  CLIENT_URL: z.string().optional().default("http://localhost:3000"),
  CORS_ORIGINS: z.string().optional().default("http://localhost:3000"),
});

const parsed = envSchema.safeParse({
  ...process.env,
  NODE_ENV: resolveNodeEnv(),
});

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const raw = parsed.data;

const corsOrigins = raw.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const trustedOrigins = raw.BETTER_AUTH_TRUSTED_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  ...raw,
  corsOrigins: corsOrigins.length > 0 ? corsOrigins : [raw.CLIENT_URL],
  trustedOrigins:
    trustedOrigins.length > 0
      ? trustedOrigins
      : Array.from(new Set([raw.CLIENT_URL, ...corsOrigins])),
  isProduction: raw.NODE_ENV === "production",
  isTest: raw.NODE_ENV === "test",
  sslCommerzIsLive: raw.SSLCOMMERZ_IS_LIVE === "true",
};

export type Env = typeof env;
