// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkUrl, isBlockedAddress, safeFetch } from "./net";

describe("isBlockedAddress", () => {
  it.each([
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
    "224.0.0.1", "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "64:ff9b::a9fe:a9fe",
    "2002:7f00:1::", "not-an-ip",
  ])("закрыт %s", (ip) => expect(isBlockedAddress(ip)).toBe(true));

  it.each(["93.184.216.34", "8.8.8.8", "172.32.0.1", "2a00:1450:4001:80b::200e"])("открыт %s", (ip) =>
    expect(isBlockedAddress(ip)).toBe(false));
});

describe("checkUrl", () => {
  it.each(["file:///etc/passwd", "ftp://x.example/", "https://user:pw@x.example/", "https://x.example:8080/", "не ссылка"])(
    "отклоняет %s",
    (url) => expect(() => checkUrl(url)).toThrow(),
  );
  it("пропускает обычную ссылку", () => expect(checkUrl("https://kaspi.kz/shop/p/1/").hostname).toBe("kaspi.kz"));
});

describe("safeFetch", () => {
  // Настоящий сервер на localhost: до него нельзя достучаться ни по IP, ни по имени.
  const server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<title>secret</title>"));
  let port = 0;
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("не ходит на localhost по IP и по имени", async () => {
    await expect(safeFetch("http://127.0.0.1/", "html")).rejects.toMatchObject({ reason: "blocked_address" });
    await expect(safeFetch("http://localhost/", "html")).rejects.toMatchObject({ reason: "blocked_address" });
    // Нестандартный порт режется ещё до соединения.
    await expect(safeFetch(`http://127.0.0.1:${port}/`, "html")).rejects.toMatchObject({ reason: "bad_port" });
  });
});
