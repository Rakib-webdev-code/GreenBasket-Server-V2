import mongoose from "mongoose";

export interface IProduct {
  name: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  unit: string;
  stock: number;
  sku?: string;
  categoryId: mongoose.Types.ObjectId;
  storeId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  isActive: boolean;
  isFeatured: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const productSchema = new mongoose.Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    images: {
      type: [{ type: String, trim: true }],
      required: true,
      validate: {
        validator: (value: string[]) => value.length >= 1 && value.length <= 8,
        message: "A product must have between 1 and 8 images"
      }
    },
    unit: { type: String, required: true, trim: true, maxlength: 30 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    sku: { type: String, trim: true, uppercase: true, maxlength: 60 },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true
    },
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    isActive: { type: Boolean, default: true, required: true },
    isFeatured: { type: Boolean, default: false, required: true }
  },
  { timestamps: true, versionKey: false }
);

productSchema.index({ storeId: 1, isActive: 1, createdAt: -1 });
productSchema.index({ categoryId: 1, isActive: 1 });
productSchema.index({ name: "text", description: "text" });
productSchema.index({ isFeatured: 1, isActive: 1 });

export const Product =
  mongoose.models.Product ||
  mongoose.model<IProduct>("Product", productSchema, "products");