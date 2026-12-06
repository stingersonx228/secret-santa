import { describe, expect, it } from "vitest";
import { errorCode, safeNext } from "./errors";

describe("errorCode", () => {
  it("returns contract codes from P0001 messages", () => {
    expect(errorCode({ message: "INVITE_INVALID", code: "P0001" })).toBe("INVITE_INVALID");
  });
  it("maps permission and auth failures to NOT_AUTHENTICATED", () => {
    expect(errorCode({ message: "permission denied for function x", code: "42501" })).toBe("NOT_AUTHENTICATED");
    expect(errorCode({ message: "JWT expired", code: "PGRST301" })).toBe("NOT_AUTHENTICATED");
  });
  it("falls back to UNKNOWN", () => {
    expect(errorCode({ message: "boom" })).toBe("UNKNOWN");
    expect(errorCode(null)).toBe("UNKNOWN");
  });
});

describe("safeNext", () => {
  it("keeps relative paths", () => expect(safeNext("/join/ABCD2345")).toBe("/join/ABCD2345"));
  it("rejects external and protocol-relative targets", () => {
    expect(safeNext("https://evil.example")).toBe("/groups");
    expect(safeNext("//evil.example")).toBe("/groups");
    expect(safeNext("/\\evil.example")).toBe("/groups");
    // Таб, перевод строки и смесь слэшей: браузер склеивает их в «//evil.example».
    expect(safeNext("/\t/evil.example")).toBe("/groups");
    expect(safeNext("/\n/evil.example")).toBe("/groups");
    expect(safeNext("/\\/evil.example")).toBe("/groups");
    expect(safeNext("\t//evil.example")).toBe("/groups");
    expect(safeNext(null)).toBe("/groups");
  });
});
