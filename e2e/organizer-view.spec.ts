import { expect, test } from "@playwright/test";

test.use({ locale: "ru-RU", timezoneId: "Asia/Almaty", extraHTTPHeaders: { "Accept-Language": "ru" } });

// «Что видит организатор»: живые запросы с токеном организатора. Ни одной чужой строки, все проверки зелёные.
test("организатор видит только свою пару и числа", async ({ page }) => {
  await page.goto("/login?next=/groups");
  await page.getByRole("button", { name: /^Томирис/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.getByRole("link", { name: /Друзья · пары готовы/ }).click();
  await page.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  await page.goto(`${new URL(page.url()).pathname}/progress`);

  const block = page.getByRole("region", { name: "Что видит организатор" });
  await expect(block).toBeVisible();
  await expect(block.getByText("доступно чужих: 0")).toHaveCount(3);
  await expect(block.getByText("строк в ответе: 1 · доступно чужих: 0")).toBeVisible();
  await expect(block.locator("svg.text-coral")).toHaveCount(0);
});
