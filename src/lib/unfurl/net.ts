import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import type { Readable } from "node:stream";
import zlib from "node:zlib";

// Загрузка чужой страницы по ссылке пользователя. Главная угроза: SSRF, то есть попытка через наш сервер
// достучаться до внутренней сети (метаданные облака, localhost, приватные адреса). Поэтому адрес проверяется
// в момент соединения (после DNS, на каждом редиректе), а не по строке URL: так не пройдёт и DNS rebinding.

// Два отдельных списка: BlockList сверяет IPv4 ещё и с IPv4-mapped правилами IPv6, и «::ffff:0:0/96»
// в общем списке закрыл бы весь интернет.
const blocked4 = new BlockList();
const blocked6 = new BlockList();
const V4: Array<[string, number]> = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
];
// IPv6: служебные, локальные и все диапазоны, внутри которых может прятаться IPv4 (mapped, NAT64, 6to4, Teredo).
const V6: Array<[string, number]> = [
  ["::", 127], ["::ffff:0:0", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["100::", 64], ["2001::", 23],
  ["2001:db8::", 32], ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
];
for (const [net, prefix] of V4) blocked4.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of V6) blocked6.addSubnet(net, prefix, "ipv6");

/** true, если на этот адрес ходить нельзя (приватный, локальный, служебный или вообще не IP). */
export function isBlockedAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return blocked4.check(address, "ipv4");
  if (version === 6) return blocked6.check(address, "ipv6");
  return true;
}

export class UnfurlError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

/** Ссылка, по которой вообще можно идти: http(s), стандартный порт, без логина в адресе. */
export function checkUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnfurlError("bad_url");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new UnfurlError("bad_protocol");
  if (url.username || url.password) throw new UnfurlError("credentials_in_url");
  if (url.port && url.port !== "80" && url.port !== "443") throw new UnfurlError("bad_port");
  // Для адреса-IP Node соединяется без DNS-поиска, safeLookup не вызовется: проверяем здесь.
  // URL уже привёл «2130706433» и «0x7f.1» к 127.0.0.1, так что обходных записей нет.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isBlockedAddress(host)) throw new UnfurlError("blocked_address");
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

// DNS-поиск для http(s).request: если хоть один адрес закрыт, соединения не будет.
function safeLookup(hostname: string, options: { all?: boolean; family?: number | string }, callback: LookupCallback) {
  dnsLookup(hostname, { family: options.family as 0 | 4 | 6 | undefined, all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
      return callback(Object.assign(new Error("blocked address"), { code: "EBLOCKED" }), "");
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

export type Expect = "html" | "json" | "image" | "relay";

export type FetchedPage = { url: URL; contentType: string; body: Buffer };

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 5000;
const MAX_BYTES = 2 * 1024 * 1024;

const ACCEPT: Record<Expect, string> = {
  html: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
  json: "application/json",
  image: "image/webp,image/png,image/jpeg;q=0.9",
  relay: "text/plain,text/html;q=0.9",
};

/** Картинки, которые мы готовы хранить у себя. */
export const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

function typeAllowed(contentType: string, expect: Expect) {
  const type = contentType.split(";")[0].trim().toLowerCase();
  if (expect === "image") return type in IMAGE_TYPES;
  // Ридер страниц отдаёт исходный HTML как text/plain.
  if (expect === "relay") return type === "text/plain" || type === "text/html";
  return expect === "html" ? type === "text/html" || type === "application/xhtml+xml" : type === "application/json" || type === "text/plain";
}

type Raw = { status: number; location: string | null; contentType: string; body: Buffer };

function requestOnce(url: URL, expect: Expect, signal: AbortSignal, extraHeaders: Record<string, string> = {}): Promise<Raw> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "GET",
        agent: false,
        lookup: safeLookup as never,
        signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; SecretSantaBot/1.0; link preview)",
          Accept: ACCEPT[expect],
          "Accept-Language": "ru,kk;q=0.9,en;q=0.8",
          "Accept-Encoding": "gzip, deflate, br",
          ...extraHeaders,
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location ?? null, contentType, body: Buffer.alloc(0) });
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new UnfurlError(`http_${status}`));
        }
        if (!typeAllowed(contentType, expect)) {
          res.destroy();
          return reject(new UnfurlError("bad_content_type"));
        }
        const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
        let stream: Readable = res;
        if (encoding === "gzip" || encoding === "x-gzip") stream = res.pipe(zlib.createGunzip());
        else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());
        else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
        // Лимит считается после распаковки: «zip-бомба» тоже упрётся в 2 МБ.
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new UnfurlError("too_large"));
            return;
          }
          chunks.push(chunk);
        });
        stream.on("end", () => resolve({ status, location: null, contentType, body: Buffer.concat(chunks) }));
        stream.on("error", () => reject(new UnfurlError("decode_failed")));
      },
    );
    req.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "EBLOCKED") reject(new UnfurlError("blocked_address"));
      else if (err.name === "AbortError") reject(new UnfurlError("timeout"));
      else reject(new UnfurlError("network"));
    });
    req.end();
  });
}

/**
 * Безопасно скачать страницу: только http(s) на стандартных портах, только публичные адреса,
 * не больше 3 редиректов, 5 секунд на всё, не больше 2 МБ, только ожидаемый тип ответа.
 */
export async function safeFetch(
  raw: string | URL,
  expect: Expect,
  signal: AbortSignal = AbortSignal.timeout(TIMEOUT_MS),
  extraHeaders: Record<string, string> = {},
): Promise<FetchedPage> {
  let url = checkUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const res = await requestOnce(url, expect, signal, extraHeaders);
    if (!res.location) return { url, contentType: res.contentType, body: res.body };
    url = checkUrl(new URL(res.location, url));
  }
  throw new UnfurlError("too_many_redirects");
}

/** Текст страницы в правильной кодировке: из заголовка, иначе из <meta charset>, иначе UTF-8. */
export function decodeBody(body: Buffer, contentType: string): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  const head = body.subarray(0, 4096).toString("latin1");
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  for (const label of [fromHeader, fromMeta, "utf-8"]) {
    if (!label) continue;
    try {
      return new TextDecoder(label).decode(body);
    } catch {
      // Неизвестная кодировка: пробуем следующую.
    }
  }
  return body.toString("utf8");
}
