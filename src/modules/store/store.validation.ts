import { z } from "zod";

const addressSchema = z.object({
  addressLine: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().min(2).max(80)
});

const contactNumberSchema = z.string()
  .trim()
  .min(7)
  .max(20)
  .regex(/^[0-9+\-() ]+$/, "Invalid contact number");

export const createStoreSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).optional(),
  logo: z.string().url().optional().or(z.literal("")),
  address: addressSchema,
  contactNumber: contactNumberSchema
});

export const updateStoreSchema = createStoreSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required"
  });

export const updateStoreStatusSchema = z.object({
  status: z.enum(["active", "inactive"])
});

export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;
