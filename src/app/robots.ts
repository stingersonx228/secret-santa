import type { MetadataRoute } from "next";

// Поисковикам открыт только лендинг; API, группы и профили закрыты. ИИ-краулерам закрыто всё,
// жёсткий блок для них стоит в Vercel Firewall (managed rule «AI bots»), этот файл — вежливая просьба.
const AI_CRAWLERS = ["GPTBot", "ChatGPT-User", "OAI-SearchBot", "ClaudeBot", "anthropic-ai", "CCBot", "Google-Extended", "PerplexityBot", "Bytespider", "Amazonbot", "meta-externalagent"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: AI_CRAWLERS, disallow: "/" },
      { userAgent: "*", allow: "/", disallow: ["/api/", "/groups/", "/join/", "/profile", "/notifications", "/onboarding"] },
    ],
  };
}
