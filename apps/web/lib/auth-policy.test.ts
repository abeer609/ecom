import { describe, expect, it } from "vitest";
import {
  buildJwtPayload,
  isSelfAdminMutation,
  resolveOAuthSignupRole,
  resolveSignupRole,
  SELF_ADMIN_MUTATION_PATHS,
} from "./auth-policy";

describe("isSelfAdminMutation", () => {
  it("blocks an admin from changing their own role", () => {
    expect(isSelfAdminMutation("/admin/set-role", { userId: "u1" }, "u1")).toBe(
      true,
    );
  });

  it("blocks an admin from banning themselves", () => {
    expect(isSelfAdminMutation("/admin/ban-user", { userId: "u1" }, "u1")).toBe(
      true,
    );
  });

  it("allows an admin to change another user", () => {
    expect(isSelfAdminMutation("/admin/set-role", { userId: "u2" }, "u1")).toBe(
      false,
    );
  });

  it("ignores unrelated endpoints and missing sessions", () => {
    expect(isSelfAdminMutation("/admin/list-users", { userId: "u1" }, "u1")).toBe(
      false,
    );
    expect(isSelfAdminMutation("/admin/set-role", { userId: "u1" }, undefined)).toBe(
      false,
    );
    expect(
      SELF_ADMIN_MUTATION_PATHS.every((path) =>
        path.startsWith("/admin/"),
      ),
    ).toBe(true);
  });
});

describe("resolveSignupRole", () => {
  it("accepts customer and seller during email sign-up", () => {
    expect(resolveSignupRole("/sign-up/email", { signupRole: "user" })).toBe(
      "user",
    );
    expect(resolveSignupRole("/sign-up/email", { signupRole: "seller" })).toBe(
      "seller",
    );
  });

  it("rejects admin and unknown roles", () => {
    expect(
      resolveSignupRole("/sign-up/email", { signupRole: "admin" }),
    ).toBeUndefined();
    expect(
      resolveSignupRole("/sign-up/email", { signupRole: "owner" }),
    ).toBeUndefined();
    expect(resolveSignupRole("/sign-up/email", {})).toBeUndefined();
  });

  it("ignores every other endpoint", () => {
    expect(
      resolveSignupRole("/sign-in/email", { signupRole: "seller" }),
    ).toBeUndefined();
    expect(
      resolveSignupRole("/admin/create-user", { signupRole: "seller" }),
    ).toBeUndefined();
    expect(resolveSignupRole(undefined, { signupRole: "seller" })).toBeUndefined();
  });
});

describe("resolveOAuthSignupRole", () => {
  it("accepts customer and seller from OAuth state", () => {
    expect(resolveOAuthSignupRole({ signupRole: "user" })).toBe("user");
    expect(resolveOAuthSignupRole({ signupRole: "seller" })).toBe("seller");
  });

  it("rejects admin, unknown values and empty state", () => {
    expect(resolveOAuthSignupRole({ signupRole: "admin" })).toBeUndefined();
    expect(resolveOAuthSignupRole({ signupRole: "owner" })).toBeUndefined();
    expect(resolveOAuthSignupRole({})).toBeUndefined();
    expect(resolveOAuthSignupRole(null)).toBeUndefined();
  });
});

describe("buildJwtPayload", () => {
  it("only includes id and role", () => {
    const payload = buildJwtPayload({
      id: "u1",
      role: "user",
      email: "user@example.com",
      name: "User",
    } as { id: string; role?: string; email?: string; name?: string });

    expect(payload).toEqual({ id: "u1", role: "user" });
    expect(Object.keys(payload).sort()).toEqual(["id", "role"]);
  });
});
