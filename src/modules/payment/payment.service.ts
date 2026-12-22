import { randomBytes } from "node:crypto";
import Order from "../order/order.model.js";
import { prepareSslOrderForRetry, releaseSslOrderStock } from "../order/order.service.js";
import { User } from "../user/user.model.js";

const SANDBOX_SESSION_URL = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const LIVE_SESSION_URL = "https://securepay.sslcommerz.com/gwprocess/v4/api.php";
const SANDBOX_VALIDATION_URL = "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";
const LIVE_VALIDATION_URL = "https://securepay.sslcommerz.com/validator/api/validationserverAPI.php";
const SANDBOX_TRANSACTION_QUERY_URL = "https://sandbox.sslcommerz.com/validator/api/merchantTransIDvalidationAPI.php";
const LIVE_TRANSACTION_QUERY_URL = "https://securepay.sslcommerz.com/validator/api/merchantTransIDvalidationAPI.php";

const getConfig = () => {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD;
  const backendUrl = process.env.BACKEND_URL?.replace(/\/+$/, "");
  const frontendUrl = process.env.FRONTEND_URL?.replace(/\/+$/, "");
  const isLive = process.env.SSLCOMMERZ_IS_LIVE === "true";

  if (!storeId || !storePassword || !backendUrl || !frontendUrl) {
    throw new Error("SSLCommerz or application URL environment variables are missing.");
  }

  return {
    storeId,
    storePassword,
    backendUrl,
    frontendUrl,
    isLive,
    sessionUrl: isLive ? LIVE_SESSION_URL : SANDBOX_SESSION_URL,
    validationUrl: isLive ? LIVE_VALIDATION_URL : SANDBOX_VALIDATION_URL,
    transactionQueryUrl: isLive ? LIVE_TRANSACTION_QUERY_URL : SANDBOX_TRANSACTION_QUERY_URL
  };
};

const postForm = async (url: string, values: Record<string, string>) => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(values),
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`SSLCommerz request failed with HTTP ${response.status}.`);
  }

  return response.json() as Promise<Record<string, any>>;
};

export const initiateSslPayment = async (orderId: string, customerId: string) => {
  const config = getConfig();

  const order = await Order.findById(orderId);
  if (!order) throw new Error("Order not found.");

  if (String(order.customerId) !== customerId) {
    throw new Error("You are not allowed to pay for this order.");
  }

  if (order.orderStatus === "cancelled") {
    throw new Error("Cancelled orders cannot be paid.");
  }

  if (order.paymentStatus === "paid") {
    throw new Error("This order has already been paid.");
  }

  if (
    order.paymentMethod === "sslcommerz" &&
    order.paymentStatus === "pending" &&
    order.transactionId
  ) {
    const previousTransaction = await queryTransaction(config, order.transactionId);
    if (!previousTransaction) {
      throw new Error("The previous transaction cannot be verified. Please contact support before retrying.");
    }

    const previousStatus = String(previousTransaction.status || "").toUpperCase();

    if (previousStatus === "VALID" || previousStatus === "VALIDATED") {
      const previousValId = String(previousTransaction.val_id || "");
      if (!previousValId) {
        throw new Error("The previous payment requires manual verification.");
      }

      const previousValidation = await validateTransaction(
        previousValId,
        order.transactionId,
        order.totalAmount
      );

      if (previousValidation.riskLevel === "0") {
        const paidOrder = await Order.findOneAndUpdate(
          {
            _id: order._id,
            transactionId: order.transactionId,
            paymentMethod: "sslcommerz",
            paymentStatus: "pending",
            orderStatus: { $ne: "cancelled" },
            stockReleasedAt: null
          },
          { $set: { paymentStatus: "paid", paidAt: new Date() } },
          { new: true }
        );

        if (!paidOrder) {
          const latest = await Order.findById(order._id).select("paymentStatus");
          if (latest?.paymentStatus === "paid") {
            throw new Error("This order has already been paid.");
          }
          throw new Error("Payment status changed during verification. Please contact support.");
        }

        throw new Error("This order has already been paid.");
      }

      throw new Error("The previous payment is under review. Please contact support.");
    }

    if (!["FAILED", "CANCELLED", "EXPIRED", "UNATTEMPTED"].includes(previousStatus)) {
      throw new Error("The previous payment is still pending. Please wait before retrying.");
    }

    const failedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        transactionId: order.transactionId,
        paymentMethod: "sslcommerz",
        paymentStatus: "pending",
        stockReleasedAt: null
      },
      { $set: { paymentStatus: "failed" } },
      { new: true }
    );

    if (!failedOrder) {
      const latest = await Order.findById(order._id).select("paymentStatus");
      if (latest?.paymentStatus !== "failed") {
        throw new Error("Payment status changed during retry verification. Please contact support.");
      }
    }

    order.paymentStatus = "failed";
  }

  if (order.paymentMethod === "sslcommerz" && order.paymentStatus === "failed") {
    await prepareSslOrderForRetry(order._id.toString());
    order.paymentStatus = "pending";
    order.transactionId = null;
  }

  if (!Number.isFinite(order.totalAmount) || order.totalAmount <= 0) {
    throw new Error("Invalid order amount.");
  }

  const customer = await User.findById(customerId).select("name email");

  if (!customer || !customer.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
    throw new Error("A valid customer email is required for online payment.");
  }

  const transactionId = `GB${Date.now().toString(36)}${randomBytes(8).toString("hex")}`;

  const session = await postForm(config.sessionUrl, {
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: Number(order.totalAmount).toFixed(2),
    currency: "BDT",
    tran_id: transactionId,
    success_url: `${config.backendUrl}/api/v1/payments/sslcommerz/success`,
    fail_url: `${config.backendUrl}/api/v1/payments/sslcommerz/fail`,
    cancel_url: `${config.backendUrl}/api/v1/payments/sslcommerz/cancel`,
    ipn_url: `${config.backendUrl}/api/v1/payments/sslcommerz/ipn`,
    cus_name: customer.name || order.deliveryAddress.customerName,
    cus_email: customer.email,
    cus_phone: order.deliveryAddress.contactNumber,
    cus_add1: order.deliveryAddress.address,
    cus_city: "Joypurhat",
    cus_state: "Rajshahi",
    cus_postcode: "5900",
    cus_country: "Bangladesh",
    product_name: `GreenBasket order ${order.orderNumber}`,
    product_category: "Grocery",
    product_profile: "general",
    shipping_method: "NO",
    num_of_item: String(
      order.items.reduce((sum: number, item: any) => sum + item.quantity, 0)
    )
  });

  if (session.status !== "SUCCESS" || typeof session.GatewayPageURL !== "string") {
    throw new Error(session.failedreason || "SSLCommerz could not create a payment session.");
  }

  let gatewayUrl: URL;

  try {
    gatewayUrl = new URL(session.GatewayPageURL);
  } catch {
    throw new Error("SSLCommerz returned an invalid gateway URL.");
  }

  if (
    gatewayUrl.protocol !== "https:" ||
    gatewayUrl.hostname !== new URL(config.sessionUrl).hostname
  ) {
    throw new Error("SSLCommerz returned an untrusted gateway URL.");
  }

  order.paymentMethod = "sslcommerz";
  order.paymentStatus = "pending";
  order.transactionId = transactionId;
  await order.save();

  return {
    gatewayUrl: gatewayUrl.toString(),
    transactionId,
    orderNumber: order.orderNumber
  };
};

const validateTransaction = async (
  valId: string,
  expectedTransactionId: string,
  expectedAmount: number
) => {
  const config = getConfig();

  const result = await postForm(config.validationUrl, {
    val_id: valId,
    store_id: config.storeId,
    store_passwd: config.storePassword,
    format: "json"
  });

  const status = String(result.status || "").toUpperCase();
  const amount = Number(result.amount);
  const currency = String(result.currency || "").toUpperCase();

  if (
    !["VALID", "VALIDATED"].includes(status) ||
    result.tran_id !== expectedTransactionId ||
    result.val_id !== valId ||
    // The validation API response normally has no store_id.
    (result.store_id !== undefined && result.store_id !== config.storeId) ||
    !Number.isFinite(amount) ||
    Math.abs(amount - expectedAmount) > 0.01 ||
    currency !== "BDT"
  ) {
    throw new Error("SSLCommerz transaction validation failed.");
  }

  return {
    riskLevel: String(result.risk_level ?? "1"),
    status
  };
};

const queryTransaction = async (
  config: ReturnType<typeof getConfig>,
  transactionId: string
): Promise<Record<string, any> | null> => {
  const url = new URL(config.transactionQueryUrl);
  url.searchParams.set("tran_id", transactionId);
  url.searchParams.set("store_id", config.storeId);
  url.searchParams.set("store_passwd", config.storePassword);
  url.searchParams.set("v", "1");
  url.searchParams.set("format", "json");

  const response = await fetch(url, {
    method: "GET",
    signal: AbortSignal.timeout(15000)
  });

  if (!response.ok) {
    throw new Error(`SSLCommerz transaction query failed with HTTP ${response.status}.`);
  }

  const result = await response.json() as Record<string, any>;

  if (result.APIConnect !== "DONE") {
    throw new Error("SSLCommerz transaction query authentication failed.");
  }

  const entries = Array.isArray(result.element)
    ? result.element
    : result.element
      ? [result.element]
      // A single transaction can come back as top-level fields.
      : result.tran_id
        ? [result]
        : [];

  const transaction = entries.find(
    (entry: Record<string, any>) => String(entry.tran_id || "") === transactionId
  );

  if (!transaction) return null;

  if (
    transaction.amount !== undefined &&
    Math.abs(Number(transaction.amount) - Number(result.element?.amount ?? transaction.amount)) > 0.01
  ) {
    throw new Error("Transaction query returned inconsistent amount data.");
  }

  return transaction as Record<string, any>;
};

export const findOrderIdByTransactionId = async (transactionId: string) => {
  if (!transactionId) return null;
  const order = await Order.findOne({ transactionId }).select("_id").lean();
  return order?._id.toString() ?? null;
};
export const processSslCallback = async (
  body: Record<string, any>,
  callbackStatus: "success" | "fail" | "cancel"
) => {
  const transactionId = String(body.tran_id || "");

  if (!transactionId) {
    throw new Error("Missing transaction ID.");
  }

  const order = await Order.findOne({ transactionId });

  if (!order) {
    throw new Error("Payment order was not found.");
  }

  if (order.paymentStatus === "paid") {
    return {
      orderId: order._id.toString(),
      result: "success" as const
    };
  }

  if (order.paymentStatus !== "pending" || order.paymentMethod !== "sslcommerz") {
    throw new Error("This order is not awaiting an SSLCommerz payment.");
  }

  let valId = String(body.val_id || "");

  if (callbackStatus !== "success") {
    const config = getConfig();
    const gatewayTransaction = await queryTransaction(config, transactionId);

    if (!gatewayTransaction) {
      throw new Error("SSLCommerz could not find this transaction.");
    }

    const gatewayStatus = String(gatewayTransaction.status || "").toUpperCase();

    if (gatewayStatus === "PENDING") {
      return {
        orderId: order._id.toString(),
        result: "review" as const
      };
    }

    if (gatewayStatus === "FAILED" || gatewayStatus === "CANCELLED" ||
        gatewayStatus === "EXPIRED" || gatewayStatus === "UNATTEMPTED") {
      await releaseSslOrderStock(order._id.toString());

      return {
        orderId: order._id.toString(),
        result: gatewayStatus === "CANCELLED" || callbackStatus === "cancel"
          ? "cancelled" as const
          : "failed" as const
      };
    }

    if (gatewayStatus !== "VALID" && gatewayStatus !== "VALIDATED") {
      throw new Error("SSLCommerz returned an unrecognized transaction status.");
    }

    valId = String(gatewayTransaction.val_id || valId);
  }

  if (!valId) {
    throw new Error("Missing SSLCommerz validation ID.");
  }

  const validation = await validateTransaction(
    valId,
    transactionId,
    order.totalAmount
  );

  if (validation.riskLevel !== "0") {
    return {
      orderId: order._id.toString(),
      result: "review" as const
    };
  }

  const paidOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      transactionId,
      paymentMethod: "sslcommerz",
      paymentStatus: "pending",
      orderStatus: { $ne: "cancelled" },
      stockReleasedAt: null
    },
    {
      $set: { paymentStatus: "paid", paidAt: new Date() }
    },
    { new: true }
  );

  if (!paidOrder) {
    const latestOrder = await Order.findById(order._id).select("paymentStatus stockReleasedAt");

    if (latestOrder?.paymentStatus === "paid") {
      return {
        orderId: order._id.toString(),
        result: "success" as const
      };
    }

    return {
      orderId: order._id.toString(),
      result: "review" as const
    };
  }

  return {
    orderId: paidOrder._id.toString(),
    result: "success" as const
  };
};
