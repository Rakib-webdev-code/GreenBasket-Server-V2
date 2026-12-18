import { model, models, Schema, Types } from "mongoose";

export interface ISession {
  userId: Types.ObjectId;
  refreshTokenHash: string;
  expiresAt: Date;
  lastUsedAt?: Date;
  revokedAt: Date | null;
  userAgent?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const sessionSchema = new Schema<ISession>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    refreshTokenHash: {
      type: String,
      required: true,
      select: false
    },
    expiresAt: {
      type: Date,
      required: true
    },
    lastUsedAt: {
      type: Date
    },
    revokedAt: {
      type: Date,
      default: null
    },
    userAgent: {
      type: String,
      trim: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Session lookup and automatic cleanup of expired session documents.
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session =
  models.Session || model<ISession>("Session", sessionSchema, "sessions");
