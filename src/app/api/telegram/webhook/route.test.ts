// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc }) }));

const { POST } = await import("./route");

const SECRET = "test-secret_0123456789";
const TOKEN = "ab".repeat(32);

const call = (text: string, secret: string | null = SECRET) =>
  POST(new NextRequest("https://santa.example/api/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...(secret ? { "x-telegram-bot-api-secret-token": secret } : {}) },
    body: JSON.stringify({ update_id: 1, message: { chat: { id: 42, type: "private" }, from: { language_code: "en" }, text } }),
  }));

describe("POST /api/telegram/webhook", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.example");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "anon-key");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://santa.example");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", SECRET);
    rpc.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is off without the webhook secret", async () => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "");
    expect((await call("/stop")).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects requests without the right secret header", async () => {
    expect((await call("/stop", null)).status).toBe(401);
    expect((await call("/stop", `${SECRET}x`)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("links the chat by token and replies in the profile language", async () => {
    rpc.mockResolvedValue({ data: "kk", error: null });
    const res = await call(`/start ${TOKEN}`);
    expect(rpc).toHaveBeenCalledWith("telegram_link", { p_secret: SECRET, p_token: TOKEN, p_chat_id: 42 });
    const body = await res.json();
    expect(body).toMatchObject({ method: "sendMessage", chat_id: 42, text: expect.stringMatching(/Telegram қосылды/) });
    expect(body.reply_markup.inline_keyboard[0][0].web_app.url).toBe("https://santa.example");
  });

  it("explains an expired or used link", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "NOT_FOUND", code: "P0001", details: "" } });
    expect((await (await call(`/start ${TOKEN}`)).json()).text).toMatch(/expired or was already used/);
  });

  it("unlinks on /stop", async () => {
    rpc.mockResolvedValue({ data: "ru", error: null });
    expect((await (await call("/stop")).json()).text).toMatch(/^Уведомления отключены/);
    expect(rpc).toHaveBeenCalledWith("telegram_unlink_chat", { p_secret: SECRET, p_chat_id: 42 });
    rpc.mockResolvedValue({ data: null, error: null });
    expect((await (await call("/stop")).json()).text).toMatch(/not connected/);
  });

  it("greets without touching the database and acknowledges foreign updates", async () => {
    expect((await (await call("hello")).json()).text).toMatch(/^Hi!/);
    expect((await (await call("/start")).json()).text).toMatch(/^Hi!/);
    expect((await (await call("/start nope")).json()).text).toMatch(/expired/);
    const res = await POST(new NextRequest("https://santa.example/api/telegram/webhook", {
      method: "POST", headers: { "x-telegram-bot-api-secret-token": SECRET }, body: "not json",
    }));
    expect(await res.json()).toEqual({ ok: true });
    expect(rpc).not.toHaveBeenCalled();
  });
});
