import { expect, test } from "@playwright/test";

test.describe("localization", () => {
  test.use({ locale: "kk-KZ", extraHTTPHeaders: { "Accept-Language": "kk-KZ,kk;q=0.9" } });

  test("picks Kazakh from the browser and switches language on demand", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "kk");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Құпия");

    await page.getByRole("radio", { name: "English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Secret");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test("unknown pages show a localized 404", async ({ page }) => {
  const response = await page.goto("/definitely-missing");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("link", { name: /На главную|Басты бетке|Go home/ })).toBeVisible();
});
