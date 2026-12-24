import mongoose, { Schema, model } from "mongoose";
import Order from "../order/order.model.js";

const schema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ["percent", "fixed"], required: true },
    value: { type: Number, required: true, min: 1 },
    minOrder: { type: Number, default: 0, min: 0 },
    usageLimit: { type: Number, required: true, min: 1 },
    expiresAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

export const Coupon = mongoose.models.Coupon || model("Coupon", schema);

const fail = (message: string) => Object.assign(new Error(message), { statusCode: 400 });

// Usage is counted from orders, so cancelled and failed orders free their slot.
export const activeUse = (code: string) => ({
  couponCode: code,
  orderStatus: { $ne: "cancelled" },
  paymentStatus: { $ne: "failed" }
});

export async function checkCoupon(rawCode: string, customerId: string, amount: number) {
  const code = rawCode.trim().toUpperCase();
  const coupon: any = await Coupon.findOne({ code, isActive: true }).lean();

  if (!coupon) throw fail("This coupon code is not valid.");
  if (new Date(coupon.expiresAt).getTime() < Date.now()) throw fail("This coupon has expired.");
  if (amount < coupon.minOrder) throw fail(`This coupon needs an order of at least ৳${coupon.minOrder}.`);
  if ((await Order.countDocuments(activeUse(code))) >= coupon.usageLimit) {
    throw fail("This coupon has reached its usage limit.");
  }
  if (await Order.exists({ ...activeUse(code), customerId })) {
    throw fail("You have already used this coupon.");
  }

  const raw = coupon.type === "percent" ? (amount * coupon.value) / 100 : coupon.value;
  // Keep at least ৳1 of groceries payable.
  const discount = Math.max(0, Math.min(Math.round(raw * 100) / 100, amount - 1));

  return { code, discount, usageLimit: coupon.usageLimit as number };
}
