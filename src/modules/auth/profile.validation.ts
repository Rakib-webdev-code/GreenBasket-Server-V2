import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  photoURL: z.string().trim().url().optional().or(z.literal(""))
}).refine(
  (value) => value.name !== undefined || value.photoURL !== undefined,
  { message: "At least one profile field is required" }
);
