export interface SellerProduct {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  category: string;
  images: string[];
  price: number;
  stock: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export function formatBdt(paisa: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 2,
  }).format(paisa / 100);
}
