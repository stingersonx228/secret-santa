import { expect, test, type Browser, type Page } from "@playwright/test";

// Цикл формирования группы глазами живых людей: каждый демо-герой в своей сессии браузера.
// Создание, приглашение, вступление (ссылкой и кодом), повторы и ошибки, вишлист, исключения,
// исключение участника, выход, передача роли организатора, правка и удаление группы.
// Запуск против прода: E2E_BASE_URL=https://secret-santa-tau-liard.vercel.app pnpm e2e e2e/group-cycle.spec.ts
// Группа создаётся своя и удаляется в конце; демо-группы не трогаем.

test.describe.configure({ mode: "serial" });

const pad = (n: number) => String(n).padStart(2, "0");
/** Значение для input[type=datetime-local] через `days` дней (часовой пояс браузера = Алматы). */
function localInput(days: number) {
  const d = new Date(Date.now() + days * 864e5);
  const almaty = new Date(d.toLocaleString("en-US", { timeZone: "Asia/Almaty" }));
  return `${almaty.getFullYear()}-${pad(almaty.getMonth() + 1)}-${pad(almaty.getDate())}T12:00`;
}

async function hero(browser: Browser, baseURL: string, name: string, next = "/groups"): Promise<Page> {
  const context = await browser.newContext({ baseURL, locale: "ru-RU", timezoneId: "Asia/Almaty", extraHTTPHeaders: { "Accept-Language": "ru" } });
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept(dialog.type() === "prompt" ? (page as Page & { promptAnswer?: string }).promptAnswer : undefined));
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

const membersHeading = (page: Page) => page.getByRole("heading", { name: /^Участники \(\d+\)$/ });
// Строка участника только в списке участников: у гирлянды свой скрытый список для экранного диктора.
const memberRow = (page: Page, name: string) => page.getByRole("list", { name: /^Участники/ }).getByRole("listitem").filter({ hasText: name });

test("полный цикл формирования группы", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const baseURL = String(testInfo.project.use.baseURL);
  const groupName = `Цикл ${testInfo.project.name} ${Date.now() % 100000}`;

  // 1. Алия создаёт группу. Сначала пустая форма показывает ошибки.
  const aliya = await hero(browser, baseURL, "Алия");
  await aliya.goto("/groups/new");
  await aliya.getByRole("button", { name: "Создать группу" }).click();
  await expect(aliya.getByText("Название от 1 до 80 символов.")).toBeVisible();
  await aliya.getByLabel("Название").fill(groupName);
  await aliya.getByLabel("Бюджет подарка").fill("3000");
  await aliya.getByLabel("Дата жеребьёвки").fill(localInput(2));
  await aliya.getByLabel("Дата вручения").fill(localInput(6));
  await aliya.getByRole("button", { name: "Создать группу" }).click();
  await aliya.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupUrl = new URL(aliya.url()).pathname;
  await expect(aliya.getByRole("heading", { level: 1, name: groupName })).toBeVisible();
  await expect(membersHeading(aliya)).toHaveText("Участники (1)");
  const code = (await aliya.locator("p[aria-label^='Код приглашения']").innerText()).trim();
  expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);

  // 2. Бекзат открывает ссылку-приглашение без входа: вход с возвратом, потом «Вступить».
  const bekzat = await hero(browser, baseURL, "Бекзат", `/join/${code}`);
  await expect(bekzat).toHaveURL(new RegExp(`/join/${code}$`));
  await expect(bekzat.getByRole("heading", { name: groupName })).toBeVisible();
  await bekzat.getByRole("button", { name: "Вступить" }).click();
  await bekzat.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(membersHeading(bekzat)).toHaveText("Участники (2)");

  // 3. Повторная ссылка не дублирует участие; неверный код даёт понятную ошибку.
  await bekzat.goto(`/join/${code}`);
  await expect(bekzat.getByText(`Вы уже в группе «${groupName}»`)).toBeVisible();
  await bekzat.goto("/join/ZZZZZZZZ");
  await expect(bekzat.getByText("Приглашение не найдено. Проверьте код.")).toBeVisible();

  // 4. Дана вводит код руками: строчными и с пробелом.
  const dana = await hero(browser, baseURL, "Дана");
  await dana.getByLabel("Код приглашения").fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4).toLowerCase()}`);
  await dana.getByRole("button", { name: "Найти группу" }).click();
  await dana.getByRole("button", { name: "Вступить" }).click();
  await dana.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(membersHeading(dana)).toHaveText("Участники (3)");

  // 5. Бекзат заполняет вишлист, организатор видит счётчик.
  await bekzat.goto(`${groupUrl}/wishlist`);
  await bekzat.getByLabel("Что это").fill("Термос");
  await bekzat.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(bekzat.getByText("Термос", { exact: true })).toBeVisible();
  await aliya.goto(groupUrl);
  await expect(aliya.getByText("Вишлисты: 1 из 3")).toBeVisible();

  // 6. Исключение Бекзат и Дана; участник не видит вкладку исключений.
  await aliya.goto(`${groupUrl}/exclusions`);
  await aliya.locator("label", { hasText: "Бекзат" }).click();
  await aliya.locator("label", { hasText: "Дана" }).click();
  await aliya.getByRole("button", { name: "Добавить набор" }).click();
  await expect(aliya.getByText("Бекзат · Дана")).toBeVisible();
  await bekzat.goto(groupUrl);
  await expect(bekzat.getByRole("link", { name: "Исключения" })).toHaveCount(0);

  // 7. Организатор исключает Дану: её исключения снимаются сами.
  await aliya.goto(groupUrl);
  await memberRow(aliya, "Дана").getByRole("button", { name: "Исключить" }).click();
  await expect(membersHeading(aliya)).toHaveText("Участники (2)");
  await aliya.goto(`${groupUrl}/exclusions`);
  await expect(aliya.getByText("Исключений нет.")).toBeVisible();

  // 8. Дана возвращается по коду; Бекзат выходит сам.
  await dana.goto(`/join/${code}`);
  await dana.getByRole("button", { name: "Вступить" }).click();
  await dana.waitForURL(new RegExp(`${groupUrl}$`));
  await bekzat.goto(groupUrl);
  await bekzat.getByRole("button", { name: "Выйти из группы" }).click();
  await bekzat.waitForURL(/\/groups$/);
  await expect(bekzat.getByText(groupName)).toHaveCount(0);

  // 9. Организатор не может просто выйти; передаёт роль Дане и выходит.
  await aliya.goto(groupUrl);
  await expect(aliya.getByText("Чтобы выйти, сначала передайте роль организатора другому участнику.")).toBeVisible();
  await memberRow(aliya, "Дана").getByRole("button", { name: "Сделать организатором" }).click();
  // Ждём ответа сервера: строка Даны показывает новую роль, только потом вкладка «Настройки» пропадает.
  await expect(memberRow(aliya, "Дана")).toContainText("организатор", { timeout: 15_000 });
  await expect(aliya.getByRole("link", { name: "Настройки" })).toHaveCount(0, { timeout: 15_000 });
  await aliya.getByRole("button", { name: "Выйти из группы" }).click();
  await aliya.waitForURL(/\/groups$/);

  // 10. Новый организатор правит название и удаляет группу (подтверждение вводом названия).
  await dana.goto(`${groupUrl}/settings`);
  const renamed = `${groupName} ✓`;
  await dana.getByLabel("Название").fill(renamed);
  await dana.getByRole("button", { name: "Сохранить" }).click();
  await dana.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(dana.getByRole("heading", { level: 1, name: renamed })).toBeVisible();
  await dana.goto(`${groupUrl}/settings`);
  (dana as Page & { promptAnswer?: string }).promptAnswer = renamed;
  await dana.getByRole("button", { name: "Удалить группу" }).click();
  await dana.waitForURL(/\/groups$/);
  await expect(dana.getByText(renamed)).toHaveCount(0);

  // 11. Ссылка на удалённую группу больше не работает.
  await dana.goto(`/join/${code}`);
  await expect(dana.getByText("Приглашение не найдено. Проверьте код.")).toBeVisible();
});
