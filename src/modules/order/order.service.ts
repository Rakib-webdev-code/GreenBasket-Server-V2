import mongoose from "mongoose";
import Order from "./order.model.js";
import { Product } from "../product/product.model.js";

function makeError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export async function createCodOrder(customerId: string, input: any) {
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
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw makeError(`Invalid price for ${product.name}.`, 400);
    }

    const lineTotal = unitPrice * quantity;
    subtotal += lineTotal;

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
      lineTotal
    });
  }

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

    const orderNumber = `GB-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const order = await Order.create({
      orderNumber,
      customerId,
      items: orderItems,
      fulfillment: [...storeMap.values()],
      deliveryAddress: input.deliveryAddress,
      subtotal,
      deliveryFee: 0,
      totalAmount: subtotal,
      paymentMethod: "cod",
      paymentStatus: "pending",
      orderStatus: "pending"
    });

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

export async function getCustomerOrders(customerId: string) {
  return Order.find({ customerId }).sort({ createdAt: -1 }).lean();
}

export async function cancelCustomerOrder(customerId: string, orderId: string) {
  const order: any = await Order.findOne({ _id: orderId, customerId });

  if (!order) throw makeError("Order not found.", 404);
  if (order.orderStatus !== "pending") {
    throw makeError("Only pending orders can be cancelled.", 400);
  }
  if (order.paymentMethod !== "cod" || order.paymentStatus === "paid") {
    throw makeError("This order cannot be cancelled through this action.", 400);
  }

  order.orderStatus = "cancelled";
  for (const group of order.fulfillment) {
    group.status = "cancelled";
    group.updatedAt = new Date();
  }

  await order.save();

  await Promise.all(
    order.items.map((item: any) =>
      Product.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.quantity } }
      )
    )
  );

  return order;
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
        deliveredOrders: {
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
    deliveredOrders: 0,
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