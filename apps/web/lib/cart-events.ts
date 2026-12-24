export const CART_UPDATED_EVENT = "cart:updated";

export function notifyCartUpdated(itemCount: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<number>(CART_UPDATED_EVENT, { detail: itemCount }),
  );
}
