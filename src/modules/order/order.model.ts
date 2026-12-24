import mongoose, { Schema, model } from "mongoose";

const orderItemSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  productName: { type: String, required: true },
  storeName: { type: String, required: true },
  image: { type: String, default: "" },
  unit: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  compareAtPrice: { type: Number, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 }
}, { _id: false });

const fulfillmentSchema = new Schema({
  storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true },
  storeName: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "confirmed", "processing", "ready_for_delivery", "out_for_delivery", "delivered", "cancelled"],
    default: "pending"
  },
  updatedAt: { type: Date, default: Date.now },
  stockReturnedAt: { type: Date, default: null }
}, { _id: false });

const orderSchema = new Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  items: { type: [orderItemSchema], required: true },
  fulfillment: { type: [fulfillmentSchema], required: true },
  deliveryAddress: {
    customerName: { type: String, required: true },
    contactNumber: { type: String, required: true },
    address: { type: String, required: true }
  },
  subtotal: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  couponCode: { type: String, default: null, index: true },
  couponDiscount: { type: Number, default: 0, min: 0 },
  couponOriginalDiscount: { type: Number, default: 0, min: 0 },
  deliveryFee: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  paymentMethod: { type: String, enum: ["cod", "sslcommerz"], default: "cod" },
  paymentStatus: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "pending" },
  transactionId: { type: String, default: null },
  paidAt: { type: Date, default: null },
  stockReleasedAt: { type: Date, default: null },
  orderStatus: {
    type: String,
    enum: ["pending", "confirmed", "processing", "ready_for_delivery", "out_for_delivery", "delivered", "cancelled"],
    default: "pending",
    index: true
  }
}, { timestamps: true });

orderSchema.index({ customerId: 1, createdAt: -1 });
orderSchema.index({ "fulfillment.storeId": 1, createdAt: -1 });

const Order = mongoose.models.Order || model("Order", orderSchema);
export default Order;
