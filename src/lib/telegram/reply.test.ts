import { describe, expect, it } from "vitest";
import { buildReply, webAppUrl } from "./reply";

describe("buildReply", () => {
  it("answers in the requested language with an Open app button", () => {
    expect(buildReply(42, "en", "linked", "https://santa.example/some/path")).toEqual({
      method: "sendMessage",
      chat_id: 42,
      text: expect.stringContaining("Telegram is connected"),
      reply_markup: { inline_keyboard: [[{ text: "Open the app", web_app: { url: "https://santa.example" } }]] },
    });
    expect(buildReply(42, "kk", "stopped").text).toMatch(/өшірілді/);
  });

  it("falls back to Russian for unknown languages", () => {
    expect(buildReply(1, "de", "welcome").text).toMatch(/^Привет!/);
  });

  it("skips the button when the site is not https", () => {
    expect(buildReply(1, "ru", "welcome", "http://localhost:3000").reply_markup).toBeUndefined();
    expect(buildReply(1, "ru", "welcome").reply_markup).toBeUndefined();
    expect(webAppUrl("not a url")).toBeNull();
  });
});
