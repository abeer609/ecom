import Link from "next/link";
import { cn } from "cn";
import { HomeProductGrid } from "@/components/products/home-product-grid";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-10">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              Featured products
            </h2>
            <p className="text-sm text-muted-foreground">
              Fresh picks from sellers across the shop.
            </p>
          </div>
          <Link
            href="/products"
            className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}
          >
            View all
          </Link>
        </div>
        <HomeProductGrid />
      </section>
    </main>
  );
}
