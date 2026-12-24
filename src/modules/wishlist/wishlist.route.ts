import { Router } from "express";
import mongoose, { Schema, model } from "mongoose";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import { Product } from "../product/product.model.js";

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true }
  },
  { timestamps: true }
);
schema.index({ userId: 1, productId: 1 }, { unique: true });

const Wishlist = mongoose.models.Wishlist || model("Wishlist", schema);

const router = Router();
router.use(authenticate, authorize("customer"));

router.get("/", async (req, res, next) => {
  try {
    const entries: any[] = await Wishlist.find({ userId: req.auth!.id }).sort({ createdAt: -1 }).lean();
    const products = await Product.find({
      _id: { $in: entries.map((entry) => entry.productId) },
      isActive: true
    })
      .select("name price compareAtPrice unit stock images")
      .lean();
    res.json({ success: true, data: products });
  } catch (error) {
    next(error);
  }
});

router.put("/:productId", validateRequestOrigin, async (req, res, next) => {
  try {
    const productId = String(req.params.productId);
    if (!mongoose.isValidObjectId(productId) || !(await Product.exists({ _id: productId, isActive: true }))) {
      res.status(404).json({ success: false, message: "Product not found" });
      return;
    }
    const key = { userId: req.auth!.id, productId };
    await Wishlist.updateOne(key, { $setOnInsert: key }, { upsert: true });
    res.json({ success: true, data: null });
  } catch (error) {
    next(error);
  }
});

router.delete("/:productId", validateRequestOrigin, async (req, res, next) => {
  try {
    const productId = String(req.params.productId);
    if (mongoose.isValidObjectId(productId)) {
      await Wishlist.deleteOne({ userId: req.auth!.id, productId });
    }
    res.json({ success: true, data: null });
  } catch (error) {
    next(error);
  }
});

export default router;
