import type { OrderStatus, PaymentStatus } from "@ecom/shared";
import type { OrderItem } from "./orders";

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  banned?: boolean | null;
  banReason?: string | null;
  banExpires?: string | Date | null;
  createdAt?: string | Date;
}

export interface AdminOrder {
  id: string;
  userId: string;
  sellerId: string;
  paymentId: string;
  buyer: AdminUserSummary | null;
  seller: AdminUserSummary | null;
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
  payment: {
    tranId: string;
    status: PaymentStatus;
    needsReview: boolean;
    reviewReason: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOrderListResponse {
  orders: AdminOrder[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AdminPayment {
  id: string;
  userId: string;
  buyer: AdminUserSummary | null;
  tranId: string;
  amount: number;
  currency: "BDT";
  status: PaymentStatus;
  valId: string | null;
  bankTranId: string | null;
  cardType: string | null;
  riskLevel: number | null;
  needsReview: boolean;
  reviewReason: string | null;
  gatewayResponse: unknown;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminPaymentListResponse {
  payments: AdminPayment[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AdminStats {
  revenue: number;
  currency: "BDT";
  ordersByStatus: Record<string, number>;
  usersByRole: Record<string, number>;
  topProducts: {
    productId: string;
    title: string;
    quantity: number;
    revenue: number;
  }[];
}

export const ROLE_LABELS: Record<string, string> = {
  user: "Customer",
  seller: "Seller",
  admin: "Admin",
};
