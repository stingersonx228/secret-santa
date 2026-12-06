import { expect, test, type Browser, type Page } from "@playwright/test";

// Анонимный чат на двух устройствах: Санта пишет, получатель видит сообщение без перезагрузки.
// Отдельно проверяем, что Realtime подписался с токеном: страховочный опрос не должен маскировать поломку.
// Демо-группа «после жеребьёвки», демо сбрасывается каждую ночь.

const GROUP_NAME = "Друзья · пары готовы";

async function hero(browser: Browser, baseURL: string, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL, locale: "ru-RU", timezoneId: "Asia/Almaty", extraHTTPHeaders: { "Accept-Language": "ru" } });
  const page = await context.newPage();
  await page.goto("/login?next=/groups");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

/** Ждёт подтверждения сервера, что подписка на сообщения чата принята. */
function realtimeSubscribed(page: Page) {
  return new Promise<void>((resolve) => {
    page.on("websocket", (ws) => {
      ws.on("framereceived", (frame) => {
        if (String(frame.payload).includes("Subscribed to PostgreSQL")) resolve();
      });
    });
  });
}

test("сообщение Санты приходит получателю без перезагрузки", async ({ browser }, testInfo) => {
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
  await santa.getByRole("link", { name: "Написать получателю" }).click();
  await expect(santa.getByRole("heading", { name: `Чат с получателем: ${recipientName}` })).toBeVisible();

  const recipient = await hero(browser, baseURL, recipientName);
  const subscribed = realtimeSubscribed(recipient);
  await recipient.goto(`${groupPath}/santa`);
  await recipient.getByRole("link", { name: "Написать Санте" }).click();
  await expect(recipient.getByRole("heading", { name: "Чат с Тайным Сантой" })).toBeVisible();
  await subscribed;

  const text = `Проверка связи ${testInfo.project.name} ${Date.now() % 100000}`;
  await santa.getByLabel("Написать сообщение…").fill(text);
  await santa.getByRole("button", { name: "Отправить" }).click();

  // Подписку с токеном проверили выше; здесь доставка без перезагрузки. Запас на параллельные прогоны.
  await expect(recipient.getByText(text)).toBeVisible({ timeout: 4000 });
  // Получатель видит «Тайный Санта», а не имя Томирис.
  await expect(recipient.getByText("Томирис")).toHaveCount(0);

  // Уведомление о сообщении ведёт прямо в этот чат и после клика считается прочитанным.
  const chatUrl = recipient.url();
  await recipient.goto("/notifications");
  await recipient.getByText("Тайный Санта написал вам").first().click();
  await recipient.waitForURL(chatUrl);
  await recipient.goto("/notifications");
  await expect(recipient.locator("a", { hasText: "Тайный Санта написал вам" }).first().getByLabel("Не прочитано")).toHaveCount(0);
});
