import { Router, type RequestHandler } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";
import { validateRequestOrigin } from "../../middlewares/validate-origin.js";
import { uploadProductImage } from "./product-image.controller.js";

const router = Router();

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp"
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      callback(new Error("Only JPEG, PNG and WebP images are allowed"));
      return;
    }

    callback(null, true);
  }
});

const parseProductImage: RequestHandler = (req, res, next) => {
  upload.single("image")(req, res, (error: unknown) => {
    if (error) {
      const isTooLarge =
        error instanceof multer.MulterError &&
        error.code === "LIMIT_FILE_SIZE";

      res.status(isTooLarge ? 413 : 400).json({
        success: false,
        message: isTooLarge
          ? "Image size must not exceed 5 MB"
          : error instanceof Error
            ? error.message
            : "Invalid image upload"
      });
      return;
    }

    next();
  });
};

const productImageRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many image upload requests. Try again later."
  }
});

router.post(
  "/",
  validateRequestOrigin,
  authenticate,
  authorize("store_manager"),
  productImageRateLimit,
  parseProductImage,
  uploadProductImage
);

export default router;