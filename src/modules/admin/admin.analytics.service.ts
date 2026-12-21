import Order from "../order/order.model.js";

type TransactionFilters = {
  page: number;
  limit: number;
  status?: "pending" | "paid" | "failed" | "refunded";
  method?: "cod" | "sslcommerz";
  search?: string;
};

export const getAdminAnalytics = async () => {
  const [result] = await Order.aggregate([
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        deliveredOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "delivered"] }, 1, 0] }
        },
        pendingOrders: {
          $sum: { $cond: [{ $eq: ["$orderStatus", "pending"] }, 1, 0] }
        },
        paidOrders: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] }
        },
        revenue: {
          $sum: {
            $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$totalAmount", 0]
          }
        }
      }
    },
    { $project: { _id: 0 } }
  ]);

  return {
    orders: {
      total: Number(result?.totalOrders ?? 0),
      delivered: Number(result?.deliveredOrders ?? 0),
      pending: Number(result?.pendingOrders ?? 0),
      paid: Number(result?.paidOrders ?? 0)
    },
    revenue: Number(result?.revenue ?? 0)
  };
};

export const getAdminTransactions = async ({
  page,
  limit,
  status,
  method,
  search
}: TransactionFilters) => {
  const filter: Record<string, unknown> = {};

  if (status) filter.paymentStatus = status;
  if (method) filter.paymentMethod = method;

  if (search?.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escaped, "i");

    filter.$or = [
      { orderNumber: expression },
      { transactionId: expression }
    ];
  }

  const [transactions, total] = await Promise.all([
    Order.find(filter)
      .populate("customerId", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter)
  ]);

  return {
    transactions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};