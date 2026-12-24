import { describe, expect, it } from "vitest";
import { roleSchema } from "./roles.js";
import { orderStatusSchema, paymentStatusSchema } from "./statuses.js";
import {
  adminOrdersQuerySchema,
  adminPaymentsQuerySchema,
  cartItemQuantitySchema,
  productCreateSchema,
  productSearchSchema,
  productUpdateSchema,
  sellerOrderStatusUpdateSchema,
  shippingAddressSchema,
} from "./schemas.js";

describe("shared schemas", () => {
  it("accepts the three roles and rejects unknown ones", () => {
    expect(roleSchema.parse("user")).toBe("user");
    expect(roleSchema.parse("seller")).toBe("seller");
    expect(roleSchema.parse("admin")).toBe("admin");
    expect(roleSchema.safeParse("guest").success).toBe(false);
  });

  it("accepts known order and payment statuses", () => {
    expect(orderStatusSchema.parse("pending_payment")).toBe("pending_payment");
    expect(orderStatusSchema.safeParse("shipped").success).toBe(false);
    expect(paymentStatusSchema.parse("paid")).toBe("paid");
    expect(paymentStatusSchema.safeParse("refunded").success).toBe(false);
  });

  it("rejects non-integer or negative prices", () => {
    const base = {
      title: "Widget",
      description: "A widget",
      category: "tools",
      images: [],
      stock: 1,
    };
    expect(productCreateSchema.safeParse({ ...base, price: 100 }).success).toBe(true);
    expect(productCreateSchema.safeParse({ ...base, price: 10.5 }).success).toBe(false);
    expect(productCreateSchema.safeParse({ ...base, price: 0 }).success).toBe(false);
  });

  it("does not default images on a partial product update", () => {
    expect(productCreateSchema.parse({ title: "x", description: "y", category: "c", price: 1, stock: 0 })).toEqual({
      title: "x",
      description: "y",
      category: "c",
      images: [],
      price: 1,
      stock: 0,
    });
    expect(productUpdateSchema.parse({ title: "x" })).toEqual({ title: "x" });
  });

  it("parses product search defaults and rejects invalid input", () => {
    expect(productSearchSchema.parse({})).toEqual({
      sort: "newest",
      page: 1,
    });
    expect(
      productSearchSchema.parse({
        q: " mouse ",
        min: "100",
        max: "500",
        page: "2",
        sort: "price_asc",
      }),
    ).toEqual({
      q: "mouse",
      min: 100,
      max: 500,
      page: 2,
      sort: "price_asc",
    });
    expect(
      productSearchSchema.safeParse({ min: 600, max: 500 }).success,
    ).toBe(false);
    expect(productSearchSchema.safeParse({ sort: "bad" }).success).toBe(false);
    expect(productSearchSchema.safeParse({ page: 0 }).success).toBe(false);
    expect(productSearchSchema.safeParse({ min: 1.5 }).success).toBe(false);
  });

  it("accepts only approved or completed seller order transitions", () => {
    expect(
      sellerOrderStatusUpdateSchema.safeParse({ status: "approved" }).success,
    ).toBe(true);
    expect(
      sellerOrderStatusUpdateSchema.safeParse({ status: "completed" }).success,
    ).toBe(true);
    expect(
      sellerOrderStatusUpdateSchema.safeParse({ status: "paid" }).success,
    ).toBe(false);
    expect(
      sellerOrderStatusUpdateSchema.safeParse({ status: "cancelled" }).success,
    ).toBe(false);
  });

  it("validates admin list query filters and pagination", () => {
    expect(adminOrdersQuerySchema.parse({})).toEqual({ page: 1 });
    expect(adminOrdersQuerySchema.parse({ status: "paid", page: "2" })).toEqual({
      status: "paid",
      page: 2,
    });
    expect(adminOrdersQuerySchema.safeParse({ status: "bad" }).success).toBe(
      false,
    );
    expect(adminOrdersQuerySchema.safeParse({ page: 0 }).success).toBe(false);

    expect(adminPaymentsQuerySchema.parse({})).toEqual({ page: 1 });
    expect(
      adminPaymentsQuerySchema.parse({ status: "failed", page: "3" }),
    ).toEqual({ status: "failed", page: 3 });
    expect(adminPaymentsQuerySchema.safeParse({ status: "bad" }).success).toBe(
      false,
    );
  });

  it("requires a positive integer cart quantity", () => {
    expect(cartItemQuantitySchema.safeParse({ quantity: 2 }).success).toBe(
      true,
    );
    expect(cartItemQuantitySchema.safeParse({ quantity: 0 }).success).toBe(
      false,
    );
    expect(cartItemQuantitySchema.safeParse({ quantity: 1.5 }).success).toBe(
      false,
    );
  });

  it("requires every shipping address field", () => {
    const address = {
      name: "A",
      phone: "01700000000",
      address: "1 Road",
      city: "Dhaka",
      postcode: "1200",
      country: "BD",
    };
    expect(shippingAddressSchema.safeParse(address).success).toBe(true);
    expect(shippingAddressSchema.safeParse({ ...address, city: "" }).success).toBe(false);
  });
});
