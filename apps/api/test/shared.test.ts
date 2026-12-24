import { roleSchema } from "@ecom/shared";
import { describe, expect, it } from "vitest";

describe("@ecom/shared workspace link", () => {
  it("resolves shared schemas from the API", () => {
    expect(roleSchema.parse("seller")).toBe("seller");
  });
});
