import mongoose from "mongoose";

export const STORE_STATUSES = [
  "pending",
  "active",
  "inactive"
] as const;

export type StoreStatus = (typeof STORE_STATUSES)[number];

export interface IStoreAddress {
  addressLine: string;
  city: string;
  district: string;
  postalCode?: string;
  country: string;
}

export interface IStore {
  managerId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  logo?: string;
  address: IStoreAddress;
  contactNumber: string;
  status: StoreStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

const storeSchema = new mongoose.Schema<IStore>(
  {
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000
    },
    logo: {
      type: String,
      trim: true
    },
    address: {
      addressLine: { type: String, required: true, trim: true },
      city: { type: String, required: true, trim: true },
      district: { type: String, required: true, trim: true },
      postalCode: { type: String, trim: true },
      country: { type: String, required: true, trim: true }
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      enum: STORE_STATUSES,
      default: "pending",
      required: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

storeSchema.index({ managerId: 1 }, { unique: true });
storeSchema.index({ status: 1, createdAt: -1 });

export const Store =
  mongoose.models.Store ||
  mongoose.model<IStore>("Store", storeSchema, "stores");
