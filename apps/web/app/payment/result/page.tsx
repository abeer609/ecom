import { Suspense } from "react";
import { PaymentResult } from "@/components/payments/payment-result";

export default function PaymentResultPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">
            Loading payment result...
          </p>
        }
      >
        <PaymentResult />
      </Suspense>
    </main>
  );
}
