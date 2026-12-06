import { expect, test, type Browser, type Page } from "@playwright/test";

// Бонус 3: получатель благодарит Санту с фото, Санта видит текст и картинку у себя.
// Демо-группа «после жеребьёвки», демо сбрасывается каждую ночь и кнопкой «Сбросить демо».

const GROUP_NAME = "Друзья · пары готовы";
// Красный квадрат 16×16 в PNG: браузер пережмёт его в JPEG перед загрузкой.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGO4Y2NDEmIY1TCqYfhqAABhl1QQ50OvrwAAAABJRU5ErkJggg==",
  "base64",
);

async function hero(browser: Browser, baseURL: string, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, locale: "ru-RU", timezoneId: "Asia/Almaty", extraHTTPHeaders: { "Accept-Language": "ru" } });
  const page = await context.newPage();
  await page.goto("/login?next=/groups");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

test("получатель благодарит Санту с фото", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "один прогон: тест пишет в общую демо-группу");
  test.setTimeout(90_000);
  const baseURL = String(testInfo.project.use.baseURL);

  const santa = await hero(browser, baseURL, "Томирис");
  await santa.getByRole("link", { name: new RegExp(GROUP_NAME) }).click();
  await santa.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupPath = new URL(santa.url()).pathname;
  await santa.goto(`${groupPath}/gift`);
  // Первый взгляд на пару: запечатанный конверт, имя открывается после вскрытия.
  await santa.getByRole("button", { name: "Вскрыть конверт" }).click();
  await expect(santa.getByText("Дарю", { exact: true })).toBeVisible({ timeout: 6000 });
  const recipientName = (await santa.getByText("Дарю", { exact: true }).locator("xpath=following-sibling::p").innerText()).trim();

  const recipient = await hero(browser, baseURL, recipientName);
  await recipient.goto(`${groupPath}/santa`);
  const text = `Спасибо, Санта! ${Date.now() % 100000}`;
  await recipient.getByLabel("Что хотите сказать").fill(text);
  await recipient.locator('input[type="file"]').setInputFiles({ name: "gift.png", mimeType: "image/png", buffer: PNG });
  await expect(recipient.getByRole("img", { name: "Фото подарка" })).toBeVisible();
  await recipient.getByRole("button", { name: /благодарность/ }).click();
  await expect(recipient.getByText("Отправлено. Санта увидит благодарность у себя.")).toBeVisible({ timeout: 15_000 });

  await santa.reload();
  await expect(santa.getByRole("heading", { name: "Вас поблагодарили" })).toBeVisible();
  await expect(santa.getByText(text)).toBeVisible();
  const photo = santa.getByRole("img", { name: "Фото подарка" });
  await expect(photo).toBeVisible();
  // Картинка действительно загрузилась по подписанной ссылке, а не битая.
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});
