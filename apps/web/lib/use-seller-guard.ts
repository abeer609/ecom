"use client";

import { useRoleGuard } from "./use-role-guard";

export function useSellerGuard() {
  const { session, isPending, hasRole } = useRoleGuard("seller");
  return { session, isPending, isSeller: hasRole };
}
