import { z } from "zod";

export const managerListQuerySchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10)
});

export const managerApprovalSchema = z.object({
  status: z.enum(["approved", "rejected"])
}).strict();

export const managerAccountStatusSchema = z.object({
  accountStatus: z.enum(["active", "deactivated"])
}).strict();