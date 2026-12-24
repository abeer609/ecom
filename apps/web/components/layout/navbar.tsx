"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronDownIcon,
  LogOutIcon,
  ShoppingCartIcon,
  StoreIcon,
} from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiFetch } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { CART_UPDATED_EVENT } from "@/lib/cart-events";
import type { CartResponse } from "@/lib/products";

const ROLE_LABELS: Record<string, string> = {
  user: "Customer",
  seller: "Seller",
  admin: "Admin",
};

function getInitials(name: string | undefined, email: string | undefined) {
  const trimmedName = name?.trim();
  if (trimmedName) {
    return trimmedName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  return (email?.trim()[0] ?? "?").toUpperCase();
}

export function Navbar() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const user = session?.user;
  const userId = user?.id;
  const role = user?.role;
  const roleLabel = role ? (ROLE_LABELS[role] ?? role) : null;
  const [cartCount, setCartCount] = useState(0);
  const cartEventVersion = useRef(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const version = cartEventVersion.current;

    apiFetch<CartResponse>("/api/cart")
      .then((cart) => {
        if (!cancelled && cartEventVersion.current === version) {
          setCartCount(cart.itemCount);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    function handleCartUpdated(event: Event) {
      const itemCount = (event as CustomEvent<number>).detail;
      if (typeof itemCount === "number") {
        cartEventVersion.current += 1;
        setCartCount(itemCount);
      }
    }

    window.addEventListener(CART_UPDATED_EVENT, handleCartUpdated);
    return () =>
      window.removeEventListener(CART_UPDATED_EVENT, handleCartUpdated);
  }, []);

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4">
        <div className="flex items-center gap-1">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <StoreIcon className="size-4" />
            </span>
            <span>Ecom</span>
          </Link>
          <Link
            href="/products"
            className={cn(buttonVariants({ variant: "ghost" }), "h-8 px-3")}
          >
            Products
          </Link>
          {role === "admin" ? (
            <Link
              href="/admin"
              className={cn(buttonVariants({ variant: "ghost" }), "h-8 px-3")}
            >
              Admin
            </Link>
          ) : null}
          {role === "seller" ? (
            <>
              <Link
                href="/seller/products"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-8 px-3",
                )}
              >
                My products
              </Link>
              <Link
                href="/seller/orders"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-8 px-3",
                )}
              >
                Seller orders
              </Link>
            </>
          ) : null}
        </div>

        <nav className="flex items-center gap-1.5" aria-label="Account">
          {isPending ? (
            <span
              className="h-7 w-24 animate-pulse rounded-lg bg-muted"
              aria-hidden="true"
            />
          ) : user ? (
            <>
              <Link
                href="/orders"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-8 px-3",
                )}
              >
                Orders
              </Link>
              <Link
                href="/cart"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-8 px-3",
                )}
              >
                <span className="relative inline-flex">
                  <ShoppingCartIcon className="size-4" />
                  {cartCount > 0 ? (
                    <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[0.65rem] font-semibold leading-none text-primary-foreground">
                      {cartCount > 99 ? "99+" : cartCount}
                    </span>
                  ) : null}
                </span>
                <span className="hidden sm:inline">Cart</span>
              </Link>
              <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Open account menu"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "lg" }),
                  "gap-2 pl-1.5",
                )}
              >
                <span className="grid size-6 place-items-center rounded-full bg-primary text-[0.65rem] font-semibold text-primary-foreground">
                  {getInitials(user.name, user.email)}
                </span>
                <span className="hidden max-w-32 truncate sm:inline">
                  {user.name || user.email}
                </span>
                <ChevronDownIcon className="size-3.5 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                    <span className="truncate text-sm font-medium text-foreground">
                      {user.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.email}
                    </span>
                    {roleLabel ? (
                      <span className="mt-1 text-xs font-medium text-muted-foreground">
                        {roleLabel}
                      </span>
                    ) : null}
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void handleSignOut()}>
                  <LogOutIcon />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(buttonVariants({ variant: "ghost" }), "h-8 px-3")}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={cn(buttonVariants({ variant: "default" }), "h-8 px-3")}
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
