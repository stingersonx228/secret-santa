import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Защитные заголовки на все ответы. Строгую CSP со script-src не ставим: Next.js вставляет inline-скрипты,
// а CSP с nonce сделала бы все страницы динамическими. Директивы ниже ничего из этого не задевают:
// встраивание только в веб-версию Telegram (Mini App открывается там во фрейме; в мобильных и десктопных
// клиентах это нативное окно), запрет плагинов, подмены <base> и отправки форм на чужие адреса.
// X-Frame-Options не ставим: он не умеет список разрешённых сайтов, его заменяет frame-ancestors.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self' https://web.telegram.org; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
