export const SELF_ADMIN_MUTATION_PATHS: readonly string[] = [
  "/admin/set-role",
  "/admin/ban-user",
];

export function isSelfAdminMutation(
  path: string,
  body: { userId?: string } | undefined,
  sessionUserId: string | undefined,
): boolean {
  if (!sessionUserId) return false;
  if (!SELF_ADMIN_MUTATION_PATHS.includes(path)) return false;
  return body?.userId === sessionUserId;
}

export function resolveSignupRole(
  path: string | undefined,
  body: unknown,
): "user" | "seller" | undefined {
  if (path !== "/sign-up/email") return undefined;

  const role = (body as { signupRole?: unknown } | undefined)?.signupRole;
  if (role === "user" || role === "seller") return role;

  return undefined;
}

export function resolveOAuthSignupRole(
  state: unknown,
): "user" | "seller" | undefined {
  const role = (state as { signupRole?: unknown } | null | undefined)
    ?.signupRole;
  if (role === "user" || role === "seller") return role;

  return undefined;
}

export function buildJwtPayload(user: {
  id: string;
  role?: string | null;
}): { id: string; role?: string | null } {
  return { id: user.id, role: user.role };
}
