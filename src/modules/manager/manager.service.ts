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

  const [productCount, results] = await Promise.all([
    Product.countDocuments({ storeId }),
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
                {
                  $in: [
                    "$fulfillment.status",
                    ["confirmed", "processing", "ready_for_delivery", "out_for_delivery"]
                  ]
                },
                1,
                0
              ]
            }
          },
          deliveredOrders: {
            $sum: { $cond: [{ $eq: ["$fulfillment.status", "delivered"] }, 1, 0] }
          },
          revenue: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ["$paymentStatus", "paid"] },
                    { $eq: ["$fulfillment.status", "delivered"] }
                  ]
                },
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
    productCount,
    ...(results[0] ?? {
      totalOrders: 0,
      pendingOrders: 0,
      processingOrders: 0,
      deliveredOrders: 0,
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
    "delivered"
  ];

  if (!allowedStatuses.includes(status)) {
    throw makeError("Invalid fulfillment status.", 400);
  }

  const store = await getActiveManagerStore(managerId);
  const storeId = new mongoose.Types.ObjectId(String(store._id));

  const order: any = await Order.findOne({
    _id: orderId,
    "fulfillment.storeId": storeId
  });

  if (!order) throw makeError("Order not found for your store.", 404);

  const fulfillment = order.fulfillment.find(
    (entry: any) => String(entry.storeId) === String(storeId)
  );

  if (!fulfillment) throw makeError("Store fulfillment not found.", 404);
  if (fulfillment.status === "cancelled") {
    throw makeError("Cancelled fulfillment cannot be updated.", 400);
  }

  fulfillment.status = status;
  fulfillment.updatedAt = new Date();

  const statuses = order.fulfillment.map((entry: any) => entry.status);

  if (statuses.every((value: string) => value === "delivered")) {
    order.orderStatus = "delivered";
  } else if (statuses.every((value: string) => value === "cancelled")) {
    order.orderStatus = "cancelled";
  } else if (statuses.includes("out_for_delivery")) {
    order.orderStatus = "out_for_delivery";
  } else if (statuses.includes("ready_for_delivery")) {
    order.orderStatus = "ready_for_delivery";
  } else if (statuses.includes("processing")) {
    order.orderStatus = "processing";
  } else if (statuses.includes("confirmed")) {
    order.orderStatus = "confirmed";
  } else {
    order.orderStatus = "pending";
  }

  await order.save();

  return {
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    fulfillment: {
      storeId: String(storeId),
      status: fulfillment.status,
      updatedAt: fulfillment.updatedAt
    },
    orderStatus: order.orderStatus
  };
}