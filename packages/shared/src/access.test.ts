import { describe, expect, it } from "vitest";
import { ac, roles } from "./access.js";
import { ROLES } from "./roles.js";

describe("access control", () => {
  it("defines every app role as a real role", () => {
    expect(Object.keys(roles).sort()).toEqual([...ROLES].sort());
  });

  it("lets admins manage users and sessions", () => {
    const result = roles.admin.authorize({
      user: ["list", "set-role", "ban"],
      session: ["revoke"],
    });

    expect(result.success).toBe(true);
  });

  it("does not let users or sellers manage other users", () => {
    for (const role of [roles.user, roles.seller]) {
      expect(role.authorize({ user: ["list"] }).success).toBe(false);
      expect(role.authorize({ user: ["set-role"] }).success).toBe(false);
      expect(role.authorize({ user: ["ban"] }).success).toBe(false);
    }
  });

  it("exposes the same statements through the shared access controller", () => {
    expect(ac.newRole(roles.seller.statements).statements).toEqual(
      roles.seller.statements,
    );
  });
});
