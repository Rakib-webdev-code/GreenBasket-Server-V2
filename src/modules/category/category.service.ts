import mongoose from "mongoose";
import { Category } from "./category.model.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput
} from "./category.validation.js";

const createError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

const createSlug = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const createCategory = async (input: CreateCategoryInput) => {
  const slug = createSlug(input.slug || input.name);

  if (!slug) {
    throw createError("A valid category slug is required", 400);
  }

  return Category.create({
    ...input,
    slug
  });
};

export const getActiveCategories = async () =>
  Category.find({ isActive: true })
    .sort({ name: 1 })
    .lean();

export const getCategoryById = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid category ID", 400);
  }

  const category = await Category.findOne({
    _id: id,
    isActive: true
  }).lean();

  if (!category) {
    throw createError("Category not found", 404);
  }

  return category;
};

export const updateCategory = async (
  id: string,
  input: UpdateCategoryInput
) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid category ID", 400);
  }

  const update = { ...input };

  if (input.name && !input.slug) {
    update.slug = createSlug(input.name);
  } else if (input.slug) {
    update.slug = createSlug(input.slug);
  }

  const category = await Category.findByIdAndUpdate(
    id,
    { $set: update },
    { new: true, runValidators: true }
  );

  if (!category) {
    throw createError("Category not found", 404);
  }

  return category;
};

export const deleteCategory = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid category ID", 400);
  }

  const objectId = new mongoose.Types.ObjectId(id);

  const productCount = await mongoose.connection
    .collection("products")
    .countDocuments({ categoryId: objectId });

  if (productCount > 0) {
    throw createError(
      "Category is being used by products and cannot be deleted",
      409
    );
  }

  const category = await Category.findByIdAndDelete(id);

  if (!category) {
    throw createError("Category not found", 404);
  }

  return category;
};
