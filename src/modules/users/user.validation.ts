import { z } from "zod";
import { PASSWORD_POLICY_MESSAGE } from "../../utils/password.js";

const passwordSchema = z
  .string()
  .min(6, PASSWORD_POLICY_MESSAGE)
  .regex(/^(?=.*[a-z])(?=.*[A-Z]).{6,}$/, PASSWORD_POLICY_MESSAGE);

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
    email: z.string().trim().email("Invalid email address").toLowerCase(),
    password: passwordSchema,
    role: z.enum(["customer", "store_manager"]).default("customer"),
    phone: z.string().trim().min(6).max(30).optional(),
    address: z.string().trim().min(3).max(300).optional(),
    image: z.string().trim().url("Image must be a valid URL").optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email("Invalid email address").toLowerCase(),
    password: z.string().min(1, "Password is required"),
  }),
});

export const updateProfileSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().min(6).max(30).optional().nullable(),
      address: z.string().trim().min(3).max(300).optional().nullable(),
      image: z.string().url("Image must be a valid URL").optional().nullable(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
});

export const listUsersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    role: z.enum(["admin", "store_manager", "customer"]).optional(),
    search: z.string().trim().optional(),
    isActive: z.enum(["true", "false"]).optional(),
  }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    id: z.string().min(1, "User ID is required"),
  }),
});
