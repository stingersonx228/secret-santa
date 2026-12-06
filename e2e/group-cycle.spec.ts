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
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  return page;
}

/** Подтвердить действие в нашем окне (раньше это был window.confirm). */
async function confirmIn(page: Page, label: string) {
  await page.getByRole("dialog").getByRole("button", { name: label }).click();
}

const membersHeading = (page: Page) => page.getByRole("heading", { name: /^Участники \(\d+\)$/ });
// Строка участника только в списке участников: у гирлянды свой скрытый список для экранного диктора.
const memberRow = (page: Page, name: string) => page.getByRole("list", { name: /^Участники/ }).getByRole("listitem").filter({ hasText: name });

test("полный цикл формирования группы", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const baseURL = String(testInfo.project.use.baseURL);
  const groupName = `Цикл ${testInfo.project.name} ${Date.now() % 100000}`;

  // 1. Томирис создаёт группу. Сначала пустая форма показывает ошибки.
  const tomiris = await hero(browser, baseURL, "Томирис");
  await tomiris.goto("/groups/new");
  await tomiris.getByRole("button", { name: "Создать группу" }).click();
  await expect(tomiris.getByText("Название от 1 до 80 символов.")).toBeVisible();
  await tomiris.getByLabel("Название").fill(groupName);
  await tomiris.getByLabel("Бюджет подарка").fill("3000");
  await tomiris.getByLabel("Дата жеребьёвки").fill(localInput(2));
  await tomiris.getByLabel("Дата вручения").fill(localInput(6));
  await tomiris.getByRole("button", { name: "Создать группу" }).click();
  await tomiris.waitForURL(/\/groups\/[0-9a-f-]{36}$/);
  const groupUrl = new URL(tomiris.url()).pathname;
  await expect(tomiris.getByRole("heading", { level: 1, name: groupName })).toBeVisible();
  await expect(membersHeading(tomiris)).toHaveText("Участники (1)");
  // Код для читалок записан по буквам: «Код приглашения: A B C …».
  const code = (await tomiris.getByText(/^Код приглашения:/).textContent())!.replace("Код приглашения:", "").replace(/\s/g, "");
  expect(code).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);

  // 2. Асхат открывает ссылку-приглашение без входа: вход с возвратом, потом «Вступить».
  const askhat = await hero(browser, baseURL, "Асхат", `/join/${code}`);
  await expect(askhat).toHaveURL(new RegExp(`/join/${code}$`));
  await expect(askhat.getByRole("heading", { name: groupName })).toBeVisible();
  await askhat.getByRole("button", { name: "Вступить" }).click();
  await askhat.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(membersHeading(askhat)).toHaveText("Участники (2)");

  // 3. Повторная ссылка не дублирует участие; неверный код даёт понятную ошибку.
  await askhat.goto(`/join/${code}`);
  await expect(askhat.getByText(`Вы уже в группе «${groupName}»`)).toBeVisible();
  await askhat.goto("/join/ZZZZZZZZ");
  await expect(askhat.getByText("Приглашение не найдено. Проверьте код.")).toBeVisible();

  // 4. Малика вводит код руками: строчными и с пробелом.
  const malika = await hero(browser, baseURL, "Малика");
  await malika.getByLabel("Код приглашения").fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4).toLowerCase()}`);
  await malika.getByRole("button", { name: "Найти группу" }).click();
  await malika.getByRole("button", { name: "Вступить" }).click();
  await malika.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(membersHeading(malika)).toHaveText("Участники (3)");

  // 5. Асхат заполняет вишлист, организатор видит счётчик.
  await askhat.goto(`${groupUrl}/wishlist`);
  await askhat.getByLabel("Что это").fill("Термос");
  await askhat.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(askhat.getByText("Термос", { exact: true })).toBeVisible();
  await tomiris.goto(groupUrl);
  await expect(tomiris.getByText("Вишлисты: 1 из 3")).toBeVisible();

  // 6. Исключение Асхат и Малика; участник не видит вкладку исключений.
  await tomiris.goto(`${groupUrl}/exclusions`);
  await tomiris.locator("label", { hasText: "Асхат" }).click();
  await tomiris.locator("label", { hasText: "Малика" }).click();
  await tomiris.getByRole("button", { name: "Добавить набор" }).click();
  await expect(tomiris.getByText("Асхат · Малика")).toBeVisible();
  await askhat.goto(groupUrl);
  await expect(askhat.getByRole("link", { name: "Исключения" })).toHaveCount(0);

  // 7. Организатор исключает Дану: её исключения снимаются сами.
  await tomiris.goto(groupUrl);
  await memberRow(tomiris, "Малика").getByRole("button", { name: "Исключить" }).click();
  await confirmIn(tomiris, "Исключить");
  await expect(membersHeading(tomiris)).toHaveText("Участники (2)");
  await tomiris.goto(`${groupUrl}/exclusions`);
  await expect(tomiris.getByText("Исключений нет.")).toBeVisible();

  // 8. Малика возвращается по коду; Асхат выходит сам.
  await malika.goto(`/join/${code}`);
  await malika.getByRole("button", { name: "Вступить" }).click();
  await malika.waitForURL(new RegExp(`${groupUrl}$`));
  await askhat.goto(groupUrl);
  await askhat.getByRole("button", { name: "Выйти из группы" }).click();
  await confirmIn(askhat, "Выйти из группы");
  await askhat.waitForURL(/\/groups$/);
  await expect(askhat.getByText(groupName)).toHaveCount(0);

  // 9. Организатор не может просто выйти; передаёт роль Дане и выходит.
  await tomiris.goto(groupUrl);
  await expect(tomiris.getByText("Чтобы выйти, сначала передайте роль организатора другому участнику.")).toBeVisible();
  await memberRow(tomiris, "Малика").getByRole("button", { name: "Сделать организатором" }).click();
  await confirmIn(tomiris, "Сделать организатором");
  // Ждём ответа сервера: строка Малики показывает новую роль, только потом вкладка «Настройки» пропадает.
  await expect(memberRow(tomiris, "Малика")).toContainText("организатор", { timeout: 15_000 });
  await expect(tomiris.getByRole("link", { name: "Настройки" })).toHaveCount(0, { timeout: 15_000 });
  await tomiris.getByRole("button", { name: "Выйти из группы" }).click();
  await confirmIn(tomiris, "Выйти из группы");
  await tomiris.waitForURL(/\/groups$/);

  // 10. Новый организатор правит название и удаляет группу (подтверждение вводом названия).
  await malika.goto(`${groupUrl}/settings`);
  const renamed = `${groupName} ✓`;
  await malika.getByLabel("Название").fill(renamed);
  await malika.getByRole("button", { name: "Сохранить" }).click();
  await malika.waitForURL(new RegExp(`${groupUrl}$`));
  await expect(malika.getByRole("heading", { level: 1, name: renamed })).toBeVisible();
  await malika.goto(`${groupUrl}/settings`);
  await malika.getByRole("button", { name: "Удалить группу" }).click();
  const dialog = malika.getByRole("dialog");
  // Кнопка удаления недоступна, пока не введено точное название.
  await expect(dialog.getByRole("button", { name: "Удалить группу" })).toBeDisabled();
  await dialog.getByRole("textbox").fill(renamed);
  await dialog.getByRole("button", { name: "Удалить группу" }).click();
  await malika.waitForURL(/\/groups$/);
  await expect(malika.getByText(renamed)).toHaveCount(0);

  // 11. Ссылка на удалённую группу больше не работает.
  await malika.goto(`/join/${code}`);
  await expect(malika.getByText("Приглашение не найдено. Проверьте код.")).toBeVisible();
});
