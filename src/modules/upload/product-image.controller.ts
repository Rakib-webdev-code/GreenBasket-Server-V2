import type { Request, Response } from "express";
import { Readable } from "node:stream";
import { cloudinary, cloudinaryConfigured } from "../../config/cloudinary.js";

export const uploadProductImage = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please select a product image"
      });
      return;
    }

    if (!cloudinaryConfigured) {
      res.status(503).json({
        success: false,
        message: "Image storage is not configured"
      });
      return;
    }

    const result = await new Promise<{
      secure_url: string;
      public_id: string;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "greenbasket/products",
          resource_type: "image",
          allowed_formats: ["jpg", "jpeg", "png", "webp"]
        },
        (error, uploaded) => {
          if (error) {
            reject(error);
            return;
          }

          if (!uploaded) {
            reject(new Error("Cloudinary returned an empty upload result"));
            return;
          }

          resolve({
            secure_url: uploaded.secure_url,
            public_id: uploaded.public_id
          });
        }
      );

      Readable.from(req.file!.buffer).pipe(stream);
    });

    res.status(201).json({
      success: true,
      message: "Product image uploaded successfully",
      data: {
        photoURL: result.secure_url,
        publicId: result.public_id
      }
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Product image upload failed"
    });
  }
};