import { Router } from "express";
import mongoose, { Schema, model } from "mongoose";
import { z } from "zod";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateBody } from "../../middlewares/validate-body.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import Order from "../order/order.model.js";
import { User } from "../user/user.model.js";

const schema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    customerName: { type: String, required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "" }
  },
  { timestamps: true }
);
schema.index({ productId: 1, customerId: 1 }, { unique: true });

const Review = mongoose.models.Review || model("Review", schema);

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).default("")
});

// Bought = the order was paid or delivered, and was not cancelled.
const hasPurchased = async (customerId: string, productId: string) =>
  Boolean(
    await Order.exists({
      customerId,
      "items.productId": productId,
      orderStatus: { $ne: "cancelled" },
      $or: [{ orderStatus: "delivered" }, { paymentStatus: "paid" }]
    })
  );

const router = Router();
router.use(authenticate);

router.get("/product/:productId", async (req, res, next) => {
  try {
    const productId = String(req.params.productId);
    if (!mongoose.isValidObjectId(productId)) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    const [summary] = await Review.aggregate([
      { $match: { productId: new mongoose.Types.ObjectId(productId) } },
      { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } }
    ]);
    const reviews = await Review.find({ productId })
      .sort({ updatedAt: -1 })
      .limit(20)
      .select("customerName rating comment updatedAt")
      .lean();
    res.json({
      success: true,
      data: {
        average: summary?.average ?? 0,
        count: summary?.count ?? 0,
        reviews,
        canReview: req.auth!.role === "customer" && (await hasPurchased(req.auth!.id, productId))
      }
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  "/product/:productId",
  validateRequestOrigin,
  authorize("customer"),
  validateBody(reviewSchema),
  async (req, res, next) => {
    try {
      const productId = String(req.params.productId);
      if (!mongoose.isValidObjectId(productId) || !(await hasPurchased(req.auth!.id, productId))) {
        res.status(403).json({ success: false, message: "Only customers who bought this product can review it" });
        return;
      }
      const user: any = await User.findById(req.auth!.id);
      await Review.updateOne(
        { productId, customerId: req.auth!.id },
        { $set: { ...req.body, customerName: user?.name ?? "Customer" } },
        { upsert: true }
      );
      res.json({ success: true, data: null });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
