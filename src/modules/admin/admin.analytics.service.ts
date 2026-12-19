import Order from "../order/order.model.js";

type TransactionFilters = {
  page: number;
  limit: number;
  status?: "pending" | "paid" | "failed" | "refunded";
  method?: "cod" | "sslcommerz";
  search?: string;
};

export const getAdminAnalytics = async () => {
  const [
    totalOrders,
    deliveredOrders,
    pendingOrders,
    paidOrders,
    revenueResult
  ] = await Promise.all([
    Order.countDocuments({}),
    Order.countDocuments({ orderStatus: "delivered" }),
    Order.countDocuments({ orderStatus: "pending" }),
    Order.countDocuments({ paymentStatus: "paid" }),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      { $group: { _id: null, total: { $sum: "$totalAmount" } } }
    ])
  ]);

  return {
    orders: {
      total: totalOrders,
      delivered: deliveredOrders,
      pending: pendingOrders,
      paid: paidOrders
    },
    revenue: Number(revenueResult[0]?.total ?? 0)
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