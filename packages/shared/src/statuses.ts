import { z } from "zod";

export const ORDER_STATUSES = [
  "pending_payment",
  "paid",
  "approved",
  "completed",
  "cancelled",
] as const;

export const orderStatusSchema = z.enum(ORDER_STATUSES);

export type OrderStatus = z.infer<typeof orderStatusSchema>;

export const PAYMENT_STATUSES = ["pending", "paid", "failed", "cancelled"] as const;

export const paymentStatusSchema = z.enum(PAYMENT_STATUSES);

export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
