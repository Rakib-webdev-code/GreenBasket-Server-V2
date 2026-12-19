import { z } from "zod";

export const chatSchema = z.object({
  message: z.string().trim().min(2).max(1000)
}).strict();

export type ChatInput = z.infer<typeof chatSchema>;