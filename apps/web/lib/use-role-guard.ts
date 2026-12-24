"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { authClient } from "./auth-client";

export function useRoleGuard(role: string) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const hasRole = session?.user.role === role;

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!hasRole) {
      router.replace("/");
    }
  }, [isPending, session, hasRole, router]);

  return { session, isPending, hasRole };
}
