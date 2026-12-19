import { z } from "zod";

const name = z.string().trim().min(2).max(120);
const description = z.string().trim().min(5).max(3000);
const price = z.coerce.number().positive();
const images = z.array(z.string().url()).min(1).max(8);
const unit = z.string().trim().min(1).max(30);
const stock = z.coerce.number().int().min(0);
const sku = z.string().trim().max(60).optional();
const categoryId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid category ID");

export const createProductSchema = z.object({
  name,
  description,
  price,
  compareAtPrice: z.coerce.number().positive().optional(),
  images,
  unit,
  stock,
  sku,
  categoryId
}).strict().refine(
  (data) =>
    data.compareAtPrice === undefined ||
    data.compareAtPrice >= data.price,
  {
    message: "Compare-at price must be greater than or equal to price",
    path: ["compareAtPrice"]
  }
);

export const updateProductSchema = z.object({
  name: name.optional(),
  description: description.optional(),
  price: price.optional(),
  compareAtPrice: z.union([z.coerce.number().positive(), z.null()]).optional(),
  images: images.optional(),
  unit: unit.optional(),
  stock: stock.optional(),
  sku: z.union([sku, z.null()]).optional(),
  categoryId: categoryId.optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: "At least one field is required"
});

export const updateProductStatusSchema = z.object({
  isActive: z.boolean()
}).strict();

export const updateProductFeaturedSchema = z.object({
  isFeatured: z.boolean()
}).strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;