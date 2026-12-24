import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateBody } from "../../middlewares/validate-body.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import Order from "../order/order.model.js";
import { Product } from "../product/product.model.js";
import { activeUse, checkCoupon, Coupon } from "./coupon.service.js";

const createSchema = z
  .object({
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Use 3-20 letters or numbers"),
    type: z.enum(["percent", "fixed"]),
    value: z.number().min(1),
    minOrder: z.number().min(0).default(0),
    usageLimit: z.number().int().min(1),
    expiresAt: z.coerce.date()
  })
  .refine((c) => c.type !== "percent" || c.value <= 90, { message: "Percent cannot exceed 90", path: ["value"] })
  .refine((c) => c.expiresAt.getTime() > Date.now(), { message: "Expiry must be in the future", path: ["expiresAt"] });

const applySchema = z.object({
  code: z.string().min(1).max(20),
  items: z.array(z.object({ productId: z.string().regex(/^[a-f\d]{24}$/i), quantity: z.number().int().min(1).max(100) })).min(1).max(50)
});

const router = Router();
router.use(authenticate);

router.post("/validate", validateRequestOrigin, authorize("customer"), validateBody(applySchema), async (req, res, next) => {
  try {
    const { code, items } = req.body as z.infer<typeof applySchema>;
    const products: any[] = await Product.find({ _id: { $in: items.map((i) => i.productId) }, isActive: true }).lean();
    const amount = items.reduce((sum, item) => {
      const product = products.find((p) => String(p._id) === item.productId);
      return sum + Number(product?.price ?? 0) * item.quantity;
    }, 0);
    const result = await checkCoupon(code, req.auth!.id, amount);
    res.json({ success: true, data: { code: result.code, discount: result.discount } });
  } catch (error: any) {
    if (error.statusCode) {
      res.status(error.statusCode).json({ success: false, message: error.message });
      return;
    }
    next(error);
  }
});

router.use(authorize("admin"));

router.get("/", async (_req, res, next) => {
  try {
    const coupons: any[] = await Coupon.find().sort({ createdAt: -1 }).lean();
    const data = await Promise.all(
      coupons.map(async (c) => ({ ...c, usedCount: await Order.countDocuments(activeUse(c.code)) }))
    );
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.post("/", validateRequestOrigin, validateBody(createSchema), async (req, res, next) => {
  try {
    if (await Coupon.exists({ code: req.body.code })) {
      res.status(409).json({ success: false, message: "This code already exists" });
      return;
    }
    await Coupon.create(req.body);
    res.status(201).json({ success: true, data: null });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", validateRequestOrigin, validateBody(z.object({ isActive: z.boolean() })), async (req, res, next) => {
  try {
    const id = String(req.params.id);
    if (!mongoose.isValidObjectId(id) || !(await Coupon.findByIdAndUpdate(id, req.body))) {
      res.status(404).json({ success: false, message: "Coupon not found" });
      return;
    }
    res.json({ success: true, data: null });
  } catch (error) {
    next(error);
  }
});

export default router;
