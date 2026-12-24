import { describe, expect, it } from "vitest";
import { roleSchema } from "./roles";
import { orderStatusSchema, paymentStatusSchema } from "./statuses";
import {
  productCreateSchema,
  productUpdateSchema,
  shippingAddressSchema,
} from "./schemas";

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
