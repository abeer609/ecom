import type { OrderStatus, PaymentStatus } from "@ecom/shared";

export interface OrderItem {
  productId: string;
  title: string;
  image: string | null;
  price: number;
  quantity: number;
}

export interface OrderPayment {
  tranId: string;
  status: PaymentStatus;
  needsReview: boolean;
  reviewReason: string | null;
}

export interface Order {
  id: string;
  userId: string;
  sellerId: string;
  paymentId: string;
  items: OrderItem[];
  subtotal: number;
  shippingAddress: {
    name: string;
    phone: string;
    address: string;
    city: string;
    postcode: string;
    country: string;
  };
  status: OrderStatus;
  statusHistory: {
    status: OrderStatus;
    at: string;
    by: string;
  }[];
  payment: OrderPayment | null;
  createdAt: string;
  updatedAt: string;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending_payment: "Pending payment",
  paid: "Paid",
  approved: "Approved",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Payment pending",
  paid: "Payment successful",
  failed: "Payment failed",
  cancelled: "Payment cancelled",
};

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
