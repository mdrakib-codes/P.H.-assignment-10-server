import mongoose, { Schema, model, type Model } from "mongoose";

export const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export type BloodGroup = (typeof bloodGroups)[number];
export const userRoles = ["donor", "volunteer", "admin"] as const;
export type UserRole = (typeof userRoles)[number];
export const userStatuses = ["active", "blocked"] as const;
export type UserStatus = (typeof userStatuses)[number];

export interface UserDocument {
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  bloodGroup: BloodGroup;
  district: string;
  upazila: string;
  avatarUrl?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    bloodGroup: { type: String, enum: bloodGroups, required: true },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    upazila: { type: String, required: true, trim: true, maxlength: 100 },
    avatarUrl: { type: String, trim: true },
    role: { type: String, enum: userRoles, default: "donor" },
    status: { type: String, enum: userStatuses, default: "active" },
  },
  { timestamps: true, collection: "user" },
);

userSchema.index({ role: 1, status: 1, bloodGroup: 1, district: 1, upazila: 1 });

export const User = (mongoose.models.User as Model<UserDocument> | undefined) ?? model<UserDocument>("User", userSchema);
