import { describe, expect, it } from "vitest";
import { roleSchema } from "./roles";
import { orderStatusSchema, paymentStatusSchema } from "./statuses";
import { productCreateSchema, shippingAddressSchema } from "./schemas";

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
