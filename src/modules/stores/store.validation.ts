import { z } from "zod";

export const createStoreSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    description: z.string().trim().max(1000).optional(),
    logo: z.string().url().optional().nullable(),
    address: z.string().trim().max(300).optional(),
    phone: z.string().trim().max(30).optional(),
    email: z.string().trim().email().optional().or(z.literal("")),
    status: z.enum(["active", "inactive", "suspended"]).optional(),
    ownerManagerId: z.string().optional().nullable(),
  }),
});

export const updateStoreSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      name: z.string().trim().min(2).max(120).optional(),
      description: z.string().trim().max(1000).optional(),
      logo: z.string().url().optional().nullable(),
      address: z.string().trim().max(300).optional(),
      phone: z.string().trim().max(30).optional(),
      email: z.string().trim().email().optional().or(z.literal("")),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
});

export const storeIdParamSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});

export const listStoresQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
    search: z.string().trim().optional(),
    status: z.enum(["active", "inactive", "suspended"]).optional(),
  }),
});

export const assignManagerSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    managerId: z.string().min(1, "managerId is required"),
  }),
});

export const updateStoreStatusSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    status: z.enum(["active", "inactive", "suspended"]),
  }),
});
