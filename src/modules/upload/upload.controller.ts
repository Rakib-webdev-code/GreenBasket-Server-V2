import type { Request, Response } from "express";
import { Readable } from "node:stream";
import {
  cloudinary,
  cloudinaryConfigured
} from "../../config/cloudinary.js";

export const uploadAvatar = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    if (!cloudinaryConfigured) {
      res.status(503).json({
        success: false,
        message: "Image upload is not configured on the server"
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please select an image"
      });
      return;
    }

    const result = await new Promise<{
      secure_url: string;
      public_id: string;
    }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "greenbasket/avatars",
          resource_type: "image",
          transformation: [
            { width: 500, height: 500, crop: "limit" },
            { quality: "auto", fetch_format: "auto" }
          ]
        },
        (error, uploadResult) => {
          if (error || !uploadResult) {
            reject(error ?? new Error("Cloudinary upload failed"));
            return;
          }

          resolve({
            secure_url: uploadResult.secure_url,
            public_id: uploadResult.public_id
          });
        }
      );

      Readable.from(req.file!.buffer).pipe(stream);
    });

    res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      data: {
        photoURL: result.secure_url,
        publicId: result.public_id
      }
    });
  } catch {
    res.status(502).json({
      success: false,
      message: "Image upload failed. Please try again."
    });
  }
};
