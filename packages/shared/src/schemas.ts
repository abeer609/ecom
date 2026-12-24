import { z } from "zod";

export const paisaSchema = z.number().int().nonnegative();

export const shippingAddressSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(1).max(30),
  address: z.string().min(1).max(300),
  city: z.string().min(1).max(120),
  postcode: z.string().min(1).max(20),
  country: z.string().min(1).max(120),
});

export type ShippingAddress = z.infer<typeof shippingAddressSchema>;

const productFields = {
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(5000),
  category: z.string().min(1).max(100),
  images: z.array(z.string().url()).max(10),
  price: z.number().int().positive(),
  stock: z.number().int().nonnegative(),
};

export const productCreateSchema = z.object({
  ...productFields,
  images: productFields.images.default([]),
});

export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const productUpdateSchema = z.object(productFields).partial();

export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

export const cartItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
});

export type CartItemInput = z.infer<typeof cartItemSchema>;

export const checkoutSchema = z.object({
  shippingAddress: shippingAddressSchema,
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;
