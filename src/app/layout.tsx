import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { MotionRoot } from "@/components/MotionRoot";
import { SnowEgg } from "@/components/SnowEgg";
import { getLocale, getTranslations } from "next-intl/server";
import { Alegreya, Onest } from "next/font/google";
import "./globals.css";

const alegreya = Alegreya({
  variable: "--font-alegreya",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  weight: ["500", "700", "800"],
  display: "swap",
});

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: { default: t("title"), template: `%s · ${t("title")}` }, description: t("description") };
}

export const viewport: Viewport = {
  themeColor: "#070c17",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={`${alegreya.variable} ${onest.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <NextIntlClientProvider>
          <MotionRoot>{children}</MotionRoot>
          <SnowEgg />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
