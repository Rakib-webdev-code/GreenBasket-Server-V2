import { randomBytes } from "node:crypto";
import Order from "../order/order.model.js";
import { User } from "../user/user.model.js";

const SANDBOX_SESSION_URL = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const LIVE_SESSION_URL = "https://securepay.sslcommerz.com/gwprocess/v4/api.php";
const SANDBOX_VALIDATION_URL = "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";
const LIVE_VALIDATION_URL = "https://securepay.sslcommerz.com/validator/api/validationserverAPI.php";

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
    validationUrl: isLive ? LIVE_VALIDATION_URL : SANDBOX_VALIDATION_URL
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
    throw new Error("A payment session is already pending for this order. Check its payment status before retrying.");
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
    result.store_id !== config.storeId ||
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

  if (callbackStatus === "cancel" || callbackStatus === "fail") {
    if (order.paymentStatus === "pending") {
      order.paymentStatus = "failed";
      await order.save();
    }

    return {
      orderId: order._id.toString(),
      result: callbackStatus === "cancel" ? "cancelled" as const : "failed" as const
    };
  }

  if (order.paymentStatus !== "pending" || order.paymentMethod !== "sslcommerz") {
    throw new Error("This order is not awaiting an SSLCommerz payment.");
  }

  const valId = String(body.val_id || "");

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

  order.paymentStatus = "paid";
  await order.save();

  return {
    orderId: order._id.toString(),
    result: "success" as const
  };
};
