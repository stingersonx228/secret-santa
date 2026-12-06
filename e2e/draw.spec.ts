import { expect, test, type Browser, type Page } from "@playwright/test";

// Жеребьёвка глазами участников: своя группа из трёх, церемония перемешивания, конверт с именем получателя.
// Группа своя и удаляется в конце; демо-группы не трогаем.

const pad = (n: number) => String(n).padStart(2, "0");
function localInput(days: number) {
  const d = new Date(Date.now() + days * 864e5);
  const almaty = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Almaty" }));
  return `${almaty.getFullYear()}-${pad(almaty.getMonth() + 1)}-${pad(almaty.getDate())}T12:00`;
}

async function hero(browser: Browser, baseURL: string, name: string, next = "/groups"): Promise<Page> {
  const context = await browser.newContext({ baseURL, locale: "ru-RU", timezoneId: "Asia/Almaty", extraHTTPHeaders: { "Accept-Language": "ru" } });
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

test("жеребьёвка: церемония, конверт и своя пара", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "один прогон: тест создаёт группу на проде");
  test.setTimeout(120_000);
  const baseURL = String(testInfo.project.use.baseURL);
  const groupName = `Жеребьёвка ${Date.now() % 100000}`;

  const owner = await hero(browser, baseURL, "Томирис");
  await owner.goto("/groups/new");
  await owner.getByLabel("Название").fill(groupName);
  await owner.getByLabel("Бюджет подарка").fill("5000");
  await owner.getByLabel("Дата жеребьёвки").fill(localInput(2));
  await owner.getByLabel("Дата вручения").fill(localInput(6));
  await owner.getByRole("button", { name: "Создать группу" }).click();
  await owner.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupPath = new URL(owner.url()).pathname;
  // Код для читалок записан по буквам: «Код приглашения: A B C …».
  const code = (await owner.getByText(/^Код приглашения:/).textContent())!.replace("Код приглашения:", "").replace(/\s/g, "");

  for (const name of ["Асхат", "Малика"]) {
    const p = await hero(browser, baseURL, name, `/join/${code}`);
    await p.getByRole("button", { name: "Вступить" }).click();
    await p.waitForURL(new RegExp(`${groupPath}$`));
    await p.context().close();
  }

  await owner.goto(`${groupPath}/draw`);
  // В группе из трёх приложение предупреждает про анонимность.
  await expect(owner.getByText(/В группе из трёх анонимность условна/)).toBeVisible();
  await owner.getByRole("button", { name: "Провести жеребьёвку" }).click();
  await owner.getByRole("dialog").getByRole("button", { name: "Провести жеребьёвку" }).click();
  await expect(owner.getByText("Перемешиваем пары…")).toBeVisible();
  await expect(owner.getByText("Пары готовы!")).toBeVisible({ timeout: 15_000 });
  await owner.waitForURL(new RegExp(`${groupPath}/gift$`), { timeout: 15_000 });

  await owner.getByRole("button", { name: "Вскрыть конверт" }).click();
  const receiver = owner.getByText("Дарю", { exact: true }).locator("xpath=following-sibling::p");
  await expect(receiver).toBeVisible({ timeout: 6000 });
  await expect(receiver).toHaveText(/^(Асхат|Малика)$/);

  // Уборка: группа удаляется с подтверждением названием.
  await owner.goto(`${groupPath}/settings`);
  await owner.getByRole("button", { name: "Удалить группу" }).click();
  await owner.getByRole("dialog").getByRole("textbox").fill(groupName);
  await owner.getByRole("dialog").getByRole("button", { name: "Удалить группу" }).click();
  await owner.waitForURL(/\/groups$/);
});
