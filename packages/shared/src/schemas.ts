import { z } from "zod";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "./statuses.js";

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

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const productSearchSchema = z
  .object({
    q: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
    category: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(100).optional(),
    ),
    min: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().nonnegative().optional(),
    ),
    max: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().nonnegative().optional(),
    ),
    sort: z.preprocess(
      emptyToUndefined,
      z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
    ),
    page: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().default(1),
    ),
  })
  .refine(
    (value) =>
      value.min === undefined ||
      value.max === undefined ||
      value.min <= value.max,
    { message: "min must be less than or equal to max", path: ["min"] },
  );

export type ProductSearchInput = z.infer<typeof productSearchSchema>;

export const cartItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive(),
});

export type CartItemInput = z.infer<typeof cartItemSchema>;

export const cartItemQuantitySchema = cartItemSchema.pick({ quantity: true });

export type CartItemQuantityInput = z.infer<typeof cartItemQuantitySchema>;

export const checkoutSchema = z.object({
  shippingAddress: shippingAddressSchema,
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const sellerOrderStatusUpdateSchema = z.object({
  status: z.enum(["approved", "completed"]),
});

export type SellerOrderStatusUpdateInput = z.infer<
  typeof sellerOrderStatusUpdateSchema
>;

const adminPageSchema = z.object({
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().positive().default(1),
  ),
});

export const adminOrdersQuerySchema = adminPageSchema.extend({
  status: z.preprocess(emptyToUndefined, z.enum(ORDER_STATUSES).optional()),
});

export type AdminOrdersQueryInput = z.infer<typeof adminOrdersQuerySchema>;

export const adminPaymentsQuerySchema = adminPageSchema.extend({
  status: z.preprocess(emptyToUndefined, z.enum(PAYMENT_STATUSES).optional()),
});

export type AdminPaymentsQueryInput = z.infer<typeof adminPaymentsQuerySchema>;
