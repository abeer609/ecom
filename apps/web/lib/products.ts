export interface Product {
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

export type SellerProduct = Product;

export interface ProductSearchResponse {
  products: Product[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CartItem {
  productId: string;
  title: string;
  image: string | null;
  price: number;
  stock: number;
  quantity: number;
  lineTotal: number;
}

export interface CartResponse {
  items: CartItem[];
  subtotal: number;
  itemCount: number;
}

export function formatBdt(paisa: number) {
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    minimumFractionDigits: 2,
  }).format(paisa / 100);
}
