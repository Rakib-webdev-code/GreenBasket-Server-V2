import { z } from "zod";

export const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1),
    quantity: z.number().int().min(1).max(100)
  })).min(1).max(50),
  paymentMethod: z.enum(["cod", "sslcommerz"]).default("cod"),
  couponCode: z.string().trim().max(20).optional(),
  deliveryAddress: z.object({
    customerName: z.string().trim().min(2).max(100),
    contactNumber: z.string().trim().min(7).max(20),
    address: z.string().trim().min(8).max(500)
  })
});

export const orderIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid order ID");
