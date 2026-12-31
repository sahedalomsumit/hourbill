import { expect, test, type Page } from "@playwright/test";

async function openWorkspace(page: Page) {
  await page.goto("/login");
  await expect(page.getByText("Invoices Master").first()).toBeVisible();
  const localButton = page.getByRole("link", { name: /Open my workspace/i });
  if (await localButton.isVisible().catch(() => false)) {
    await localButton.click();
  }
  // The static export uses trailing slashes (`/dashboard/`), so match loosely.
  await page.waitForURL(/\/dashboard\/?(?:[?#].*)?$/);
}

async function addClient(page: Page, name: string, company: string, email: string) {
  await page.goto("/clients?new=1");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Contact name").fill(name);
  await page.getByLabel("Company name").fill(company);
  await page.getByLabel("Email").first().fill(email);
  await page.getByRole("button", { name: "Add client" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText(company).first()).toBeVisible();
}

test.describe("Invoices Master — offline-first workspace", () => {
  test("creates a client, invoice and PDF without a backend", async ({ page }) => {
    await openWorkspace(page);
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

    await addClient(page, "Elena Virtanen", "Nordic Craft Studio", "elena@nordiccraft.fi");

    await page.goto("/invoices/new");
    await expect(page.getByRole("heading", { name: "Create invoice" })).toBeVisible();

    await page.locator("#client_id").selectOption({ label: "Nordic Craft Studio — Elena Virtanen" });
    await page.getByLabel("Description for line 1").fill("Website Design");
    await page.getByLabel("Quantity for line 1").fill("10");
    await page.getByLabel("Unit price for line 1").fill("30");
    await page.getByLabel("VAT rate for line 1").fill("25.5");

    // Live calculation: 300 + 25.5% VAT = 376.50
    await expect(page.getByText("€376.50").first()).toBeVisible();

    await page.getByRole("button", { name: /Save & mark as sent/i }).click();
    await page.waitForURL(/\/invoice\/?\?id=/);

    const year = new Date().getFullYear();
    await expect(page.getByRole("heading", { name: new RegExp(`INV-${year}-001`) })).toBeVisible();

    // PDF is generated in the browser (no server round-trip).
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "PDF", exact: true }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`INV-${year}-001.pdf`);

    // Dashboard now reflects real records.
    await page.goto("/dashboard");
    await expect(page.getByText("€376.50").first()).toBeVisible();

    // Persistence after reload.
    await page.reload();
    await page.goto("/invoices");
    await expect(page.getByRole("link", { name: `INV-${year}-001` }).first()).toBeVisible();
  });

  test("creates an invoice offline and keeps it after reopening", async ({ page, context }) => {
    await openWorkspace(page);
    await addClient(page, "Marcus Berg", "Bloom Analytics AB", "marcus@bloomanalytics.se");

    // Warm the app shell for the routes used offline.
    await page.goto("/invoices");
    await page.goto("/invoices/new");
    await page.goto("/dashboard");

    await context.setOffline(true);

    await page.goto("/invoices/new");
    await expect(page.getByRole("heading", { name: "Create invoice" })).toBeVisible();

    await page.locator("#client_id").selectOption({ label: "Bloom Analytics AB — Marcus Berg" });
    await page.getByLabel("Description for line 1").fill("Offline consulting");
    await page.getByLabel("Quantity for line 1").fill("2");
    await page.getByLabel("Unit price for line 1").fill("150");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await page.waitForURL(/\/invoices\/?$/);

    const year = new Date().getFullYear();
    await expect(page.getByRole("link", { name: `INV-${year}-001` }).first()).toBeVisible();

    // Close and reopen while still offline.
    await page.reload();
    await expect(page.getByRole("link", { name: `INV-${year}-001` }).first()).toBeVisible();

    await page.goto("/invoices");
    await expect(page.getByRole("link", { name: `INV-${year}-001` }).first()).toBeVisible();

    await context.setOffline(false);
  });

  test("edits a draft invoice and keeps it as a draft", async ({ page }) => {
    await openWorkspace(page);
    await addClient(page, "Nora Lind", "Lind Design", "nora@linddesign.fi");

    await page.goto("/invoices/new");
    await page.locator("#client_id").selectOption({ label: "Lind Design — Nora Lind" });
    await page.getByLabel("Description for line 1").fill("Draft work");
    await page.getByLabel("Quantity for line 1").fill("1");
    await page.getByLabel("Unit price for line 1").fill("100");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await page.waitForURL(/\/invoice\/?\?id=/);

    const year = new Date().getFullYear();
    await expect(page.getByRole("heading", { name: new RegExp(`INV-${year}-001`) })).toBeVisible();
    await expect(page.getByText(/Issued .* · Due /)).toBeVisible();

    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: /Edit draft/i }).click();
    await page.waitForURL(/\/invoice\/edit\/?\?id=/);

    await page.getByLabel("Description for line 1").fill("Revised work");
    await page.getByRole("button", { name: /^Save invoice$/i }).click();
    await page.waitForURL(/\/invoice\/?\?id=/);

    await expect(page.getByText("Revised work").first()).toBeVisible();
    await expect(page.getByText("Draft").first()).toBeVisible();
  });

  test("settings persist the theme and profile", async ({ page }) => {
    await openWorkspace(page);
    await page.goto("/settings");
    await expect(page.getByRole("main").getByRole("heading", { name: "Settings" })).toBeVisible();

    await page.getByLabel("Full name").fill("Sahed Alom Sumit");
    await page.getByLabel("Business name").fill("Sumit Studio");
    await page.getByRole("button", { name: /Save profile/i }).click();
    await expect(page.getByText("Profile saved")).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Business name")).toHaveValue("Sumit Studio");

    await page.getByRole("tab", { name: "Appearance" }).click();
    await page.getByRole("radio", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveClass(/light/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/light/);

    // Dark is the first-visit default; a fresh context proves it.
    const fresh = await page.context().browser()!.newContext();
    const freshPage = await fresh.newPage();
    await freshPage.goto("http://127.0.0.1:3200/login");
    await expect(freshPage.locator("html")).toHaveClass(/dark/);
    await fresh.close();
  });
});
