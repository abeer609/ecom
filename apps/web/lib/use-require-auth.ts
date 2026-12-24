"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { authClient } from "./auth-client";

export function useRequireAuth() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    if (!isPending && !session) {
      router.replace("/login");
    }
  }, [isPending, session, router]);

  return { session, isPending, isAuthenticated: Boolean(session) };
}
