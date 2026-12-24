import { PAYMENT_STATUSES, type PaymentStatus } from "@ecom/shared";
import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface PaymentDoc {
  userId: Types.ObjectId;
  tranId: string;
  amount: number;
  currency: "BDT";
  status: PaymentStatus;
  valId?: string;
  bankTranId?: string;
  cardType?: string;
  riskLevel?: number;
  needsReview: boolean;
  reviewReason?: string;
  gatewayResponse?: unknown;
  paidAt?: Date;
  createdAt: Date;
}

const paymentSchema = new Schema<PaymentDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    tranId: { type: String, required: true, maxlength: 30 },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "amount must be an integer",
      },
    },
    currency: { type: String, enum: ["BDT"], default: "BDT", required: true },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
      required: true,
    },
    valId: { type: String },
    bankTranId: { type: String },
    cardType: { type: String },
    riskLevel: { type: Number },
    needsReview: { type: Boolean, default: false, required: true },
    reviewReason: { type: String },
    gatewayResponse: { type: Schema.Types.Mixed, select: false },
    paidAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

paymentSchema.index({ tranId: 1 }, { unique: true });
paymentSchema.index({ status: 1, createdAt: -1 });

export const Payment: Model<PaymentDoc> =
  (mongoose.models.Payment as Model<PaymentDoc> | undefined) ??
  mongoose.model<PaymentDoc>("Payment", paymentSchema);

export default Payment;
