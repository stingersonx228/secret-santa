import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ru from "../../../messages/ru.json";
import { TelegramLink } from "./TelegramLink";

const rpc = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const TOKEN = "cd".repeat(32);

const view = (linked: boolean) =>
  render(
    <NextIntlClientProvider locale="ru" messages={ru}>
      <TelegramLink botUsername="SantaBot" linked={linked} />
    </NextIntlClientProvider>,
  );

describe("TelegramLink", () => {
  beforeEach(() => {
    rpc.mockReset();
    refresh.mockReset();
  });

  it("issues a one-time link to the bot", async () => {
    rpc.mockResolvedValue({ data: TOKEN, error: null });
    view(false);
    fireEvent.click(screen.getByRole("button", { name: "Подключить Telegram" }));
    const link = await screen.findByRole("link", { name: "Открыть Telegram" });
    expect(rpc).toHaveBeenCalledWith("telegram_link_token");
    expect(link.getAttribute("href")).toBe(`https://t.me/SantaBot?start=${TOKEN}`);
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("shows the error text when the token is refused", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "NOT_AUTHENTICATED" } });
    view(false);
    fireEvent.click(screen.getByRole("button", { name: "Подключить Telegram" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("disconnects a linked account", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    view(true);
    expect(screen.getByText(ru.profile.telegramLinked)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Отключить Telegram" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("telegram_unlink");
  });
});
