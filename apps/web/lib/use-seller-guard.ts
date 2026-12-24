"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { authClient } from "./auth-client";

export function useSellerGuard() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const isSeller = session?.user.role === "seller";

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isSeller) {
      router.replace("/");
    }
  }, [isPending, session, isSeller, router]);

  return { session, isPending, isSeller };
}
