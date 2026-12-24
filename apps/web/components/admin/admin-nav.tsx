import Link from "next/link";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

const ADMIN_LINKS = [
  { href: "/admin", label: "Stats" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/payments", label: "Payments" },
];

export function AdminNav() {
  return (
    <nav className="flex flex-wrap gap-1 border-b pb-3" aria-label="Admin">
      {ADMIN_LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
