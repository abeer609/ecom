import type { OrderStatus, PaymentStatus } from "@ecom/shared";

export interface PaymentDetails {
  payment: {
    tranId: string;
    amount: number;
    currency: "BDT";
    status: PaymentStatus;
    needsReview: boolean;
    reviewReason: string | null;
    valId: string | null;
    bankTranId: string | null;
    cardType: string | null;
    riskLevel: number | null;
    paidAt: string | null;
    createdAt: string;
  };
  orders: {
    id: string;
    sellerId: string;
    subtotal: number;
    status: OrderStatus;
    items: {
      productId: string;
      title: string;
      image: string | null;
      price: number;
      quantity: number;
    }[];
    createdAt: string;
    updatedAt: string;
  }[];
}
