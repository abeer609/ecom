"use client";

import { useRoleGuard } from "./use-role-guard";

export function useAdminGuard() {
  const { session, isPending, hasRole } = useRoleGuard("admin");
  return { session, isPending, isAdmin: hasRole };
}
