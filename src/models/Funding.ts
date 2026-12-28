import mongoose, { Schema, model, type Model, type Types } from "mongoose";

export interface FundingDocument {
  user: Types.ObjectId;
  funderName: string;
  amount: number;
  currency: string;
  stripeSessionId: string;
  createdAt: Date;
}

const fundingSchema = new Schema<FundingDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    funderName: { type: String, required: true, trim: true, maxlength: 80 },
    amount: { type: Number, required: true, min: 100 },
    currency: { type: String, required: true, lowercase: true, minlength: 3, maxlength: 3 },
    stripeSessionId: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

fundingSchema.index({ createdAt: -1 });

export const Funding =
  (mongoose.models.Funding as Model<FundingDocument> | undefined) ?? model<FundingDocument>("Funding", fundingSchema);
