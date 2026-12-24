import { expect, test, type Page } from "@playwright/test";

const SELLER_EMAIL = "seed-seller-2@example.com";
const SELLER_PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";
const BUYER_PASSWORD = "Password123!";
const PRODUCT_TITLE = "IELTS Official 10 to 20 Academic Book";

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Open account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test("register, buy with SSLCommerz sandbox, and fulfil as the seller", async ({
  page,
}) => {
  const unique = Date.now();
  const buyerName = `E2E Buyer ${unique}`;
  const buyerEmail = `e2e-buyer-${unique}@example.com`;

  await page.goto("/register");
  await page.getByRole("textbox", { name: "Name" }).fill(buyerName);
  await page.getByRole("textbox", { name: "Email" }).fill(buyerEmail);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(
    BUYER_PASSWORD,
  );
  await page
    .getByRole("textbox", { name: "Confirm password" })
    .fill(BUYER_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(
    page.getByRole("heading", { name: "Featured products" }),
  ).toBeVisible();

  await page.goto("/products");
  await page.getByRole("link", { name: PRODUCT_TITLE }).first().click();
  await expect(
    page.getByRole("heading", { name: PRODUCT_TITLE }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByText("Added to cart.")).toBeVisible();

  await page.goto("/cart");
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await page.getByRole("textbox", { name: "Phone" }).fill("01700000000");
  await page.getByRole("textbox", { name: "Address" }).fill("1 E2E Road");
  await page.getByRole("textbox", { name: "City" }).fill("Dhaka");
  await page.getByRole("textbox", { name: "Postcode" }).fill("1200");
  await page.getByRole("button", { name: "Pay with SSLCommerz" }).click();

  await page.waitForURL(/sandbox\.sslcommerz\.com/, { timeout: 30_000 });
  await page
    .getByRole("textbox", { name: /Enter Card Number/i })
    .fill("4111111111111111");
  await page.getByRole("textbox", { name: /MM\/YY/i }).fill("12/30");
  await page.getByRole("textbox", { name: /CVC\/CVV/i }).fill("123");
  await page.getByRole("textbox", { name: /Card Holder Name/i }).fill(buyerName);

  const payButton = page.getByRole("button", { name: /^Pay /i });
  await expect(payButton).toBeEnabled();
  await payButton.click();

  await page.waitForURL(/indexhtmlOTP\.php/, { timeout: 30_000 });
  await page.getByRole("textbox").first().fill("123456");
  await page.getByRole("button", { name: "Success", exact: true }).click();

  await page.waitForURL(/\/payment\/result\?tran_id=/, { timeout: 30_000 });
  await expect(
    page.getByRole("heading", { name: "Payment successful" }),
  ).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();

  await signOut(page);
  await signIn(page, SELLER_EMAIL, SELLER_PASSWORD);

  await page.goto("/seller/orders");
  const sellerOrder = page
    .locator('[data-slot="card"]')
    .filter({ hasText: buyerName })
    .first();
  await expect(sellerOrder).toBeVisible();
  await expect(sellerOrder).toContainText("Paid");
  await sellerOrder.getByRole("button", { name: "Approve order" }).click();
  await expect(sellerOrder).toContainText("Approved");
  await sellerOrder.getByRole("button", { name: "Mark completed" }).click();
  await expect(sellerOrder).toContainText("Completed");

  await signOut(page);
  await signIn(page, buyerEmail, BUYER_PASSWORD);

  await page.goto("/orders");
  const buyerOrder = page.locator('[data-slot="card"]').first();
  await expect(buyerOrder).toContainText(PRODUCT_TITLE);
  await expect(buyerOrder).toContainText("Completed");
});
