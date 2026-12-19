import mongoose from "mongoose";
import { Category } from "../category/category.model.js";
import { Store } from "../store/store.model.js";
import { Product } from "./product.model.js";
import type {
  CreateProductInput,
  UpdateProductInput
} from "./product.validation.js";

const createError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

const validateId = (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid product ID", 400);
  }
};

const getActiveCategory = async (id: string) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createError("Invalid category ID", 400);
  }

  const category = await Category.findOne({ _id: id, isActive: true });

  if (!category) {
    throw createError("Active category not found", 404);
  }

  return category;
};

const getManagerStore = async (managerId: string) => {
  const store = await Store.findOne({
    managerId,
    status: "active"
  }).select("_id");

  if (!store) {
    throw createError("An active store is required", 403);
  }

  return store;
};

export const listPublicProducts = async (options: {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  storeId?: string;
  sort?: string;
}) => {
  const { page, limit, search, categoryId, storeId, sort } = options;
  const [activeStores, activeCategories] = await Promise.all([
    Store.find({ status: "active" }).select("_id").lean(),
    Category.find({ isActive: true }).select("_id").lean()
  ]);

  const activeCategoryIds = activeCategories.map((category) => category._id);

  const filter: Record<string, unknown> = {
    isActive: true,
    storeId: { $in: activeStores.map((store) => store._id) },
    categoryId: { $in: activeCategoryIds }
  };

  if (categoryId) {
    if (!mongoose.isValidObjectId(categoryId)) {
      throw createError("Invalid category ID", 400);
    }
    filter.categoryId = {
      $in: activeCategoryIds.filter((id) => id.toString() === categoryId)
    };
  }

  if (storeId) {
    if (!mongoose.isValidObjectId(storeId)) {
      throw createError("Invalid store ID", 400);
    }
    filter.storeId = {
      $in: activeStores
        .filter((store) => store._id.toString() === storeId)
        .map((store) => store._id)
    };
  }

  if (search?.trim()) {
    filter.$text = { $search: search.trim() };
  }

  const sortOptions: Record<string, 1 | -1> =
    sort === "price_asc"
      ? { price: 1 }
      : sort === "price_desc"
        ? { price: -1 }
        : sort === "oldest"
          ? { createdAt: 1 }
          : { createdAt: -1 };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate("categoryId", "name slug")
      .populate("storeId", "name")
      .sort(sortOptions)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter)
  ]);

  return {
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const getPublicProduct = async (id: string) => {
  validateId(id);

  const product = await Product.findOne({
    _id: id,
    isActive: true
  })
    .populate({
      path: "categoryId",
      match: { isActive: true },
      select: "name slug"
    })
    .populate({
      path: "storeId",
      match: { status: "active" },
      select: "name address contactNumber"
    })
    .lean();

  if (!product || !product.storeId || !product.categoryId) {
    throw createError("Product not found", 404);
  }

  return product;
};

export const listManagerProducts = async (
  managerId: string,
  page: number,
  limit: number
) => {
  const store = await getManagerStore(managerId);

  const filter = { storeId: store._id };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate("categoryId", "name slug")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter)
  ]);

  return {
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const listAdminProducts = async (
  page: number,
  limit: number
) => {
  const [products, total] = await Promise.all([
    Product.find({})
      .populate("categoryId", "name slug")
      .populate("storeId", "name status")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments({})
  ]);

  return {
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

export const createManagerProduct = async (
  managerId: string,
  input: CreateProductInput
) => {
  const store = await getManagerStore(managerId);
  await getActiveCategory(input.categoryId);

  const { compareAtPrice, sku, ...rest } = input;

  return Product.create({
    ...rest,
    ...(compareAtPrice !== undefined ? { compareAtPrice } : {}),
    ...(sku ? { sku } : {}),
    storeId: store._id,
    createdBy: new mongoose.Types.ObjectId(managerId),
    isActive: true,
    isFeatured: false
  });
};

export const updateManagerProduct = async (
  managerId: string,
  productId: string,
  input: UpdateProductInput
) => {
  validateId(productId);

  const store = await getManagerStore(managerId);

  if (input.categoryId) {
    await getActiveCategory(input.categoryId);
  }

  const product = await Product.findOne({
    _id: productId,
    storeId: store._id
  });

  if (!product) {
    throw createError("Product not found in your store", 404);
  }

  const nextPrice = input.price ?? product.price;
  const nextComparePrice =
    input.compareAtPrice === null
      ? undefined
      : input.compareAtPrice ?? product.compareAtPrice;

  if (
    nextComparePrice !== undefined &&
    nextComparePrice < nextPrice
  ) {
    throw createError(
      "Compare-at price must be greater than or equal to price",
      400
    );
  }

  const setFields = { ...input } as Record<string, unknown>;
  const unsetFields: Record<string, 1> = {};

  if (input.compareAtPrice === null) {
    unsetFields.compareAtPrice = 1;
    delete setFields.compareAtPrice;
  }

  if (input.sku === null) {
    unsetFields.sku = 1;
    delete setFields.sku;
  }

  const updateQuery: Record<string, unknown> = {};
  if (Object.keys(setFields).length > 0) {
    updateQuery.$set = setFields;
  }
  if (Object.keys(unsetFields).length > 0) {
    updateQuery.$unset = unsetFields;
  }

  return Product.findOneAndUpdate(
    { _id: productId, storeId: store._id },
    updateQuery,
    { new: true, runValidators: true }
  );
};

export const deleteManagerProduct = async (
  managerId: string,
  productId: string
) => {
  validateId(productId);

  const store = await getManagerStore(managerId);

  const product = await Product.findOneAndDelete({
    _id: productId,
    storeId: store._id
  });

  if (!product) {
    throw createError("Product not found in your store", 404);
  }

  return product;
};

export const updateAdminProductStatus = async (
  productId: string,
  isActive: boolean
) => {
  validateId(productId);

  const product = await Product.findByIdAndUpdate(
    productId,
    { $set: { isActive } },
    { new: true, runValidators: true }
  );

  if (!product) {
    throw createError("Product not found", 404);
  }

  return product;
};

export const updateAdminProductFeatured = async (
  productId: string,
  isFeatured: boolean
) => {
  validateId(productId);

  const product = await Product.findByIdAndUpdate(
    productId,
    { $set: { isFeatured } },
    { new: true, runValidators: true }
  );

  if (!product) {
    throw createError("Product not found", 404);
  }

  return product;
};