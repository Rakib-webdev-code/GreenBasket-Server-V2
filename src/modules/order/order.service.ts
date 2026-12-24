import mongoose from "mongoose";
import Order from "./order.model.js";
import { Product } from "../product/product.model.js";
import { env } from "../../config/env.js";
import { activeUse, checkCoupon, Coupon } from "../coupon/coupon.service.js";

function makeError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export async function createCodOrder(customerId: string, input: any, paymentMethod: "cod" | "sslcommerz" = "cod") {
  const quantities = new Map<string, number>();

  for (const item of input.items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }

  const ids = [...quantities.keys()];
  if (ids.some((id) => !mongoose.isValidObjectId(id))) {
    throw makeError("One or more product IDs are invalid.", 400);
  }

  const products: any[] = await Product.find({
    _id: { $in: ids },
    isActive: true
  }).populate("categoryId").populate("storeId");

  if (products.length !== ids.length) {
    throw makeError("Some products are unavailable. Please refresh your cart.", 400);
  }

  const orderItems: any[] = [];
  const storeMap = new Map<string, { storeId: string; storeName: string }>();
  let subtotal = 0;
  let discountAmount = 0;

  for (const product of products) {
    const store: any = product.storeId;
    const category: any = product.categoryId;
    const quantity = quantities.get(String(product._id)) ?? 0;

    if (!store || store.status !== "active" || !category || category.isActive === false) {
      throw makeError(`${product.name} is currently unavailable.`, 400);
    }

    if (product.stock < quantity) {
      throw makeError(`Insufficient stock for ${product.name}. Available: ${product.stock}`, 400);
    }

    const unitPrice = Number(product.price);
    const compareAtPrice = Number(product.compareAtPrice ?? product.price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(compareAtPrice) || compareAtPrice < unitPrice) {
      throw makeError(`Invalid price or discount for ${product.name}.`, 400);
    }

    const lineTotal = unitPrice * quantity;
    subtotal += compareAtPrice * quantity;
    discountAmount += (compareAtPrice - unitPrice) * quantity;

    const storeId = String(store._id);
    storeMap.set(storeId, { storeId, storeName: store.name });

    orderItems.push({
      productId: product._id,
      storeId: store._id,
      productName: product.name,
      storeName: store.name,
      image: product.images?.[0] ?? "",
      unit: product.unit,
      quantity,
      unitPrice,
      compareAtPrice,
      lineTotal
    });
  }

  // Validate before reserving stock. The discount is always computed here.
  const coupon = input.couponCode
    ? await checkCoupon(input.couponCode, customerId, subtotal - discountAmount)
    : null;

  const reserved: Array<{ productId: any; quantity: number }> = [];

  try {
    for (const item of orderItems) {
      const updated = await Product.findOneAndUpdate(
        { _id: item.productId, isActive: true, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true }
      );

      if (!updated) {
        throw makeError(`Stock changed for ${item.productName}. Please try again.`, 409);
      }

      reserved.push({ productId: item.productId, quantity: item.quantity });
    }

    const deliveryFee = subtotal - discountAmount >= env.FREE_DELIVERY_THRESHOLD_BDT
      ? 0
      : env.DELIVERY_FEE_BDT;
    const couponDiscount = coupon?.discount ?? 0;
    const totalAmount = subtotal - discountAmount - couponDiscount + deliveryFee;
    const orderNumber = `GB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const order = await Order.create({
      orderNumber,
      customerId,
      items: orderItems,
      fulfillment: [...storeMap.values()],
      deliveryAddress: input.deliveryAddress,
      subtotal,
      discountAmount,
      couponCode: coupon?.code ?? null,
      couponDiscount,
      couponOriginalDiscount: couponDiscount,
      deliveryFee,
      totalAmount,
      paymentMethod: paymentMethod,
      paymentStatus: "pending",
      orderStatus: "pending"
    });

    // Re-check after saving so two simultaneous orders cannot exceed the limit.
    if (coupon) {
      const earlier = { ...activeUse(coupon.code), _id: { $lte: order._id } };
      const [total, own] = await Promise.all([
        Order.countDocuments(earlier),
        Order.countDocuments({ ...earlier, customerId })
      ]);

      if (total > coupon.usageLimit || own > 1) {
        await Order.deleteOne({ _id: order._id });
        throw makeError("This coupon is no longer available.", 409);
      }
    }

    return order;
  } catch (error) {
    await Promise.all(
      reserved.map((item) =>
        Product.updateOne(
          { _id: item.productId },
          { $inc: { stock: item.quantity } }
        )
      )
    );
    throw error;
  }
}

export async function releaseSslOrderStock(orderId: string) {
  const session = await mongoose.startSession();

  try {
    let released = false;

    await session.withTransaction(async () => {
      const order: any = await Order.findOneAndUpdate(
        {
          _id: orderId,
          paymentMethod: "sslcommerz",
          paymentStatus: "pending",
          stockReleasedAt: null
        },
        {
          $set: {
            paymentStatus: "failed",
            stockReleasedAt: new Date()
          }
        },
        { new: true, session }
      );

      if (!order) return;

      for (const item of order.items) {
        await Product.updateOne(
          { _id: item.productId },
          { $inc: { stock: item.quantity } },
          { session }
        );
      }

      released = true;
    });

    return released;
  } finally {
    await session.endSession();
  }
}

export async function prepareSslOrderForRetry(orderId: string) {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const order: any = await Order.findOne({
        _id: orderId,
        paymentMethod: "sslcommerz",
        paymentStatus: "failed"
      }).session(session);

      if (!order) {
        throw makeError("This order is not eligible for payment retry.", 400);
      }

      if (order.couponCode) {
        const coupon: any = await Coupon.findOne({ code: order.couponCode }).session(session);
        const used = await Order.countDocuments(activeUse(order.couponCode)).session(session);
        const own = await Order.countDocuments({ ...activeUse(order.couponCode), customerId: order.customerId }).session(session);

        if (!coupon || used >= coupon.usageLimit || own > 0) {
          throw makeError("The coupon on this order is no longer available. Please place a new order.", 409);
        }
      }

      // Stock was previously released by a verified failure callback.
      // Reserve it again before creating another gateway session.
      if (order.stockReleasedAt) {
        for (const item of order.items) {
          const updated = await Product.findOneAndUpdate(
            {
              _id: item.productId,
              isActive: true,
              stock: { $gte: item.quantity }
            },
            { $inc: { stock: -item.quantity } },
            { new: true, session }
          );

          if (!updated) {
            throw makeError(
              `Insufficient stock for ${item.productName}. Please update your cart.`,
              409
            );
          }
        }
      }

      const updatedOrder = await Order.updateOne(
        {
          _id: orderId,
          paymentMethod: "sslcommerz",
          paymentStatus: "failed"
        },
        {
          $set: {
            paymentStatus: "pending",
            stockReleasedAt: null,
            transactionId: null
          }
        },
        { session }
      );

      if (updatedOrder.modifiedCount !== 1) {
        throw makeError("Could not prepare this order for retry.", 409);
      }
    });
  } finally {
    await session.endSession();
  }
}
export async function getCustomerOrders(customerId: string) {
  return Order.find({ customerId }).sort({ createdAt: -1 }).lean();
}

export async function cancelCustomerOrder(customerId: string, orderId: string) {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const order: any = await Order.findOneAndUpdate(
        {
          _id: orderId,
          customerId,
          orderStatus: "pending",
          paymentStatus: "pending",
          stockReleasedAt: null,
          $or: [
            { paymentMethod: "cod" },
            { paymentMethod: "sslcommerz", transactionId: null }
          ]
        },
        {
          $set: {
            orderStatus: "cancelled",
            stockReleasedAt: new Date()
          }
        },
        { new: true, session }
      );

      if (!order) {
        const existing = await Order.findOne({ _id: orderId, customerId }).session(session);

        if (!existing) throw makeError("Order not found.", 404);
        throw makeError("This order cannot be cancelled.", 400);
      }

      for (const group of order.fulfillment) {
        if (!group.stockReturnedAt) {
          const groupItems = order.items.filter(
            (item: any) => String(item.storeId) === String(group.storeId)
          );

          for (const item of groupItems) {
            await Product.updateOne(
              { _id: item.productId },
              { $inc: { stock: item.quantity } },
              { session }
            );
          }

          group.stockReturnedAt = new Date();
        }

        group.status = "cancelled";
        group.updatedAt = new Date();
      }

      await order.save({ session });
    });

    return await Order.findOne({ _id: orderId, customerId });
  } finally {
    await session.endSession();
  }
}
export async function getCustomerDashboardStats(customerId: string) {
  const customerObjectId = new mongoose.Types.ObjectId(customerId);

  const results = await Order.aggregate([
    { $match: { customerId: customerObjectId } },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        activeOrders: {
          $sum: {
            $cond: [
              {
                $in: [
                  "$orderStatus",
                  ["pending", "confirmed", "processing", "ready_for_delivery", "out_for_delivery"]
                ]
              },
              1,
              0
            ]
          }
        },
        pendingOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] }
        },
        deliveredOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
        },
        completedOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
        },
        cancelledOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "cancelled"] }, 1, 0] }
        },
        pendingPayments: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "pending"] }, 1, 0] }
        },
        totalSpent: {
          $sum: {
            $cond: [
              {
                $or: [
                  { $eq: ["$paymentStatus", "paid"] },
                  { $eq: ["$orderStatus", "delivered"] }
                ]
              },
              "$totalAmount",
              0
            ]
          }
        }
      }
    },
    { $project: { _id: 0 } }
  ]);

  return results[0] ?? {
    totalOrders: 0,
    activeOrders: 0,
    pendingOrders: 0,
    deliveredOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    pendingPayments: 0,
    totalSpent: 0
  };
}

export async function getCustomerOrderPaymentStatus(
  customerId: string,
  orderId: string
) {
  const order = await Order.findOne({
    _id: orderId,
    customerId
  })
    .select(
      "_id orderNumber paymentMethod paymentStatus transactionId orderStatus totalAmount"
    )
    .lean();

  if (!order) {
    throw makeError("Order not found.", 404);
  }

  return order;
}
