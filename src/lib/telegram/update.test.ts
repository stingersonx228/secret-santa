import { describe, expect, it } from "vitest";
import { parseUpdate } from "./update";

const TOKEN = "0123456789abcdef".repeat(4);

const msg = (text: string | undefined, extra: Record<string, unknown> = {}) => ({
  update_id: 1,
  message: { message_id: 7, date: 0, chat: { id: 42, type: "private" }, from: { id: 42, language_code: "ru" }, text, ...extra },
});

describe("parseUpdate", () => {
  it("reads /start with a link token", () => {
    expect(parseUpdate(msg(`/start ${TOKEN}`))).toEqual({ chatId: 42, locale: "ru", command: { kind: "start", token: TOKEN } });
  });

  it("accepts the bot name suffix and extra spaces", () => {
    expect(parseUpdate(msg(`  /start@SantaBot   ${TOKEN} `))?.command).toEqual({ kind: "start", token: TOKEN });
  });

  it("treats /start without a token as a greeting", () => {
    expect(parseUpdate(msg("/start"))?.command).toEqual({ kind: "start", token: null });
  });

  it("rejects tokens of the wrong shape without calling the database", () => {
    for (const bad of [TOKEN.toUpperCase(), TOKEN.slice(1), `${TOKEN}0`, "abc", `${TOKEN.slice(0, 63)}g`]) {
      expect(parseUpdate(msg(`/start ${bad}`))?.command).toEqual({ kind: "bad_token" });
    }
  });

  it("reads /stop and turns anything else into help", () => {
    expect(parseUpdate(msg("/stop"))?.command).toEqual({ kind: "stop" });
    expect(parseUpdate(msg("/STOP@SantaBot"))?.command).toEqual({ kind: "stop" });
    expect(parseUpdate(msg("/help"))?.command).toEqual({ kind: "help" });
    expect(parseUpdate(msg("привет"))?.command).toEqual({ kind: "help" });
    expect(parseUpdate(msg(`/start ${TOKEN} extra`))?.command).toEqual({ kind: "help" });
  });

  it("picks the reply language from the Telegram client", () => {
    expect(parseUpdate(msg("/help", { from: { id: 1, language_code: "kk" } }))?.locale).toBe("kk");
    expect(parseUpdate(msg("/help", { from: { id: 1, language_code: "en-US" } }))?.locale).toBe("en");
    expect(parseUpdate(msg("/help", { from: { id: 1, language_code: "de" } }))?.locale).toBe("ru");
    expect(parseUpdate(msg("/help", { from: undefined }))?.locale).toBe("ru");
  });

  it("ignores groups, channels, non-text and malformed updates", () => {
    expect(parseUpdate(msg(`/start ${TOKEN}`, { chat: { id: -100, type: "group" } }))).toBeNull();
    expect(parseUpdate(msg("/stop", { chat: { id: 5, type: "supergroup" } }))).toBeNull();
    expect(parseUpdate(msg(undefined))).toBeNull();
    expect(parseUpdate({ update_id: 1, edited_message: msg("/stop").message })).toBeNull();
    expect(parseUpdate({ update_id: 1, message: { chat: { id: "42", type: "private" }, text: "/stop" } })).toBeNull();
    expect(parseUpdate({ message: msg("/stop").message })).toBeNull();
    expect(parseUpdate(null)).toBeNull();
    expect(parseUpdate("garbage")).toBeNull();
  });
});
