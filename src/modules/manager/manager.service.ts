import { env } from "../../config/env.js";
import mongoose from "mongoose";
import Order from "../order/order.model.js";
import { Store } from "../store/store.model.js";
import { Product } from "../product/product.model.js";

function makeError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

async function getActiveManagerStore(managerId: string) {
  const store = await Store.findOne({ managerId }).lean();

  if (!store) throw makeError("You have not registered a store.", 404);
  if (store.status !== "active") {
    throw makeError("Your store must be active before managing orders.", 403);
  }

  return store;
}

export async function getManagerDashboardStats(managerId: string) {
  const store = await getActiveManagerStore(managerId);
  const storeId = new mongoose.Types.ObjectId(String(store._id));

  const [productStats, results] = await Promise.all([
    Product.aggregate([
      { $match: { storeId } },
      {
        $group: {
          _id: null,
          productCount: { $sum: 1 },
          availableProducts: {
            $sum: { $cond: [{ $and: [{ $eq: ["$isActive", true] }, { $gt: ["$stock", 0] }] }, 1, 0] }
          },
          lowStockProducts: {
            $sum: { $cond: [{ $and: [{ $eq: ["$isActive", true] }, { $gt: ["$stock", 0] }, { $lte: ["$stock", 5] }] }, 1, 0] }
          },
          outOfStockProducts: {
            $sum: { $cond: [{ $lte: ["$stock", 0] }, 1, 0] }
          }
        }
      },
      { $project: { _id: 0 } }
    ]),
    Order.aggregate([
      { $match: { "fulfillment.storeId": storeId } },
      { $unwind: "$fulfillment" },
      { $match: { "fulfillment.storeId": storeId } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          pendingOrders: {
            $sum: { $cond: [{ $eq: ["$fulfillment.status", "pending"] }, 1, 0] }
          },
          processingOrders: {
            $sum: {
              $cond: [
                { $in: ["$fulfillment.status", ["confirmed", "processing", "ready_for_delivery", "out_for_delivery"]] },
                1,
                0
              ]
            }
          },
          completedOrders: {
            $sum: { $cond: [{ $eq: ["$fulfillment.status", "delivered"] }, 1, 0] }
          },
          revenue: {
            $sum: {
              $cond: [
                { $or: [{ $eq: ["$paymentStatus", "paid"] }, { $eq: ["$fulfillment.status", "delivered"] }] },
                {
                  $reduce: {
                    input: {
                      $filter: {
                        input: "$items",
                        as: "item",
                        cond: { $eq: ["$$item.storeId", storeId] }
                      }
                    },
                    initialValue: 0,
                    in: { $add: ["$$value", "$$this.lineTotal"] }
                  }
                },
                0
              ]
            }
          }
        }
      },
      { $project: { _id: 0 } }
    ])
  ]);

  return {
    store: {
      id: String(store._id),
      name: store.name,
      status: store.status
    },
    ...(productStats[0] ?? {
      productCount: 0,
      availableProducts: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0
    }),
    ...(results[0] ?? {
      totalOrders: 0,
      pendingOrders: 0,
      processingOrders: 0,
      completedOrders: 0,
      revenue: 0
    })
  };
}

export async function getManagerOrders(
  managerId: string,
  page: number,
  limit: number
) {
  const store = await getActiveManagerStore(managerId);
  const storeId = new mongoose.Types.ObjectId(String(store._id));
  const filter = { "fulfillment.storeId": storeId };

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .populate("customerId", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter)
  ]);

  const safeOrders = orders.map((order: any) => ({
    ...order,
    items: order.items.filter(
      (item: any) => String(item.storeId) === String(storeId)
    ),
    fulfillment: order.fulfillment.filter(
      (entry: any) => String(entry.storeId) === String(storeId)
    )
  }));

  return {
    orders: safeOrders,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

export async function updateManagerFulfillment(
  managerId: string,
  orderId: string,
  status: string
) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw makeError("Invalid order ID.", 400);
  }

  const allowedStatuses = [
    "confirmed",
    "processing",
    "ready_for_delivery",
    "out_for_delivery",
    "delivered",
    "cancelled"
  ];

  if (!allowedStatuses.includes(status)) {
    throw makeError("Invalid fulfillment status.", 400);
  }

  const store = await getActiveManagerStore(managerId);
  const storeId = new mongoose.Types.ObjectId(String(store._id));
  const session = await mongoose.startSession();

  try {
    let response: {
      orderId: string;
      orderNumber: string;
      fulfillment: { storeId: string; status: string; updatedAt: Date };
      orderStatus: string;
    } | null = null;

    await session.withTransaction(async () => {
      const order: any = await Order.findOne({
        _id: orderId,
        "fulfillment.storeId": storeId
      }).session(session);

      if (!order) throw makeError("Order not found for your store.", 404);

      const fulfillment = order.fulfillment.find(
        (entry: any) => String(entry.storeId) === String(storeId)
      );

      if (!fulfillment) throw makeError("Store fulfillment not found.", 404);
      if (fulfillment.status === "cancelled" || fulfillment.status === "delivered") {
        throw makeError("This fulfillment can no longer be changed.", 400);
      }
      if (status === "cancelled" && order.paymentStatus === "paid") {
        throw makeError("Paid orders require an administrator refund review before cancellation.", 400);
      }
      if (status === "cancelled" && order.paymentMethod === "sslcommerz") {
        throw makeError("Online-payment orders must be handled through the payment support process.", 400);
      }

      if (status === "cancelled") {
        if (!fulfillment.stockReturnedAt) {
          const cancelledStoreItems = order.items.filter(
            (entry: any) => String(entry.storeId) === String(storeId)
          );
          for (const item of cancelledStoreItems) {
            await Product.updateOne(
              { _id: item.productId },
              { $inc: { stock: item.quantity } },
              { session }
            );
          }

          fulfillment.stockReturnedAt = new Date();
        }
      }

      fulfillment.status = status;
      fulfillment.updatedAt = new Date();

      if (order.paymentMethod === "cod") {
        const originalSubtotal = Number(order.subtotal || 0);
        const originalDiscount = Number(order.discountAmount || 0);
        const discountRate = originalSubtotal > 0
          ? Math.min(0.999999, Math.max(0, originalDiscount / originalSubtotal))
          : 0;

        const activeStoreIds = new Set(
          order.fulfillment
            .filter((entry: any) => entry.status !== "cancelled")
            .map((entry: any) => String(entry.storeId))
        );

        const remainingItems = order.items.filter(
          (item: any) => activeStoreIds.has(String(item.storeId))
        );

        const remainingNetAmount = remainingItems.reduce(
          (sum: number, item: any) => sum + Number(item.lineTotal || 0),
          0
        );

        const remainingSubtotal = remainingItems.reduce(
          (sum: number, item: any) => {
            const unitOriginalPrice = Number(
              item.compareAtPrice ??
              (discountRate > 0
                ? Number(item.unitPrice) / (1 - discountRate)
                : item.unitPrice)
            );

            return sum + unitOriginalPrice * Number(item.quantity);
          },
          0
        );

        order.subtotal = remainingSubtotal;
        order.discountAmount = Math.max(0, remainingSubtotal - remainingNetAmount);
        order.deliveryFee = remainingNetAmount > 0 &&
          remainingNetAmount < env.FREE_DELIVERY_THRESHOLD_BDT
            ? env.DELIVERY_FEE_BDT
            : 0;
        const allNetAmount = order.items.reduce(
          (sum: number, item: any) => sum + Number(item.lineTotal || 0),
          0
        );
        order.couponDiscount = allNetAmount > 0
          ? Math.round((Number(order.couponOriginalDiscount || 0) * remainingNetAmount / allNetAmount) * 100) / 100
          : 0;
        order.totalAmount = remainingNetAmount - order.couponDiscount + order.deliveryFee;
      }

      const statuses = order.fulfillment.map((entry: any) => entry.status);
      const activeStatuses = statuses.filter((value: string) => value !== "cancelled");

      if (activeStatuses.length === 0) {
        order.orderStatus = "cancelled";
      } else if (activeStatuses.every((value: string) => value === "delivered")) {
        order.orderStatus = "delivered";
      } else if (activeStatuses.includes("out_for_delivery")) {
        order.orderStatus = "out_for_delivery";
      } else if (activeStatuses.includes("ready_for_delivery")) {
        order.orderStatus = "ready_for_delivery";
      } else if (activeStatuses.includes("processing")) {
        order.orderStatus = "processing";
      } else if (activeStatuses.includes("confirmed")) {
        order.orderStatus = "confirmed";
      } else {
        order.orderStatus = "pending";
      }

      if (
        order.paymentMethod === "cod" &&
        order.paymentStatus === "pending" &&
        order.fulfillment.length > 0 &&
        order.fulfillment.every((entry: any) => ["delivered", "cancelled"].includes(entry.status)) &&
        order.fulfillment.some((entry: any) => entry.status === "delivered")
      ) {
        order.paymentStatus = "paid";
        order.paidAt = new Date();
      }

      await order.save({ session });

      response = {
        orderId: String(order._id),
        orderNumber: order.orderNumber,
        fulfillment: {
          storeId: String(storeId),
          status: fulfillment.status,
          updatedAt: fulfillment.updatedAt
        },
        orderStatus: order.orderStatus
      };
    });

    const finalResponse = response as {
      orderId: string;
      orderNumber: string;
      fulfillment: { storeId: string; status: string; updatedAt: Date };
      orderStatus: string;
    } | null;
    if (!finalResponse) throw makeError("Order status was not updated.", 409);
    return finalResponse;
  } finally {
    await session.endSession();
  }
}
