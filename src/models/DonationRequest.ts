import mongoose, { Schema, model, Types, type Model } from "mongoose";
import { bloodGroups, type BloodGroup } from "./User.js";

export const requestStatuses = ["pending", "inprogress", "done", "canceled"] as const;
export type RequestStatus = (typeof requestStatuses)[number];

export interface DonationRequestDocument {
  requester: Types.ObjectId;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  address: string;
  bloodGroup: BloodGroup;
  hospital: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: RequestStatus;
  donor?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const donationRequestSchema = new Schema<DonationRequestDocument>(
  {
    requester: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recipientName: { type: String, required: true, trim: true, maxlength: 100 },
    recipientDistrict: { type: String, required: true, trim: true, maxlength: 100 },
    recipientUpazila: { type: String, required: true, trim: true, maxlength: 100 },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    bloodGroup: { type: String, enum: bloodGroups, required: true },
    hospital: { type: String, required: true, trim: true, maxlength: 160 },
    donationDate: { type: String, required: true },
    donationTime: { type: String, required: true },
    requestMessage: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: requestStatuses, default: "pending" },
    donor: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);

donationRequestSchema.index({ status: 1, bloodGroup: 1, recipientDistrict: 1, recipientUpazila: 1, donationDate: 1 });
donationRequestSchema.index({ requester: 1, createdAt: -1 });

export const DonationRequest =
  (mongoose.models.DonationRequest as Model<DonationRequestDocument> | undefined) ??
  model<DonationRequestDocument>("DonationRequest", donationRequestSchema);
