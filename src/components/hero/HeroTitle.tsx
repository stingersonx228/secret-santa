import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { HeroFrame } from "./HeroFrame";
import { HERO_LEDS, HERO_PHOTO } from "./leds";

/** Заголовок главной: снимок деревянных букв с гирляндой, огоньки поверх оживают. Снимок есть только для ru. */
export async function HeroTitle() {
  const [locale, t] = await Promise.all([getLocale(), getTranslations("common")]);
  const name = t("appName");

  if (locale !== "ru") {
    return (
      <h1 className="font-display text-[3.4rem] leading-none font-extrabold text-balance text-snow sm:text-[6rem]">
        {name}
      </h1>
    );
  }

  return (
    <h1 className="w-full">
      <span className="sr-only">{name}</span>
      <HeroFrame>
        <Image
          src={HERO_PHOTO.src}
          width={HERO_PHOTO.width}
          height={HERO_PHOTO.height}
          alt=""
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1280px) 1200px, 100vw"
          className="hero-photo absolute inset-0 size-full"
        />
        <span aria-hidden className="absolute inset-0">
          {HERO_LEDS.map((l) => (
            <span
              key={l.id}
              className="hero-led"
              style={{ left: l.left, top: l.top, "--on": l.on, "--tw": l.tw } as React.CSSProperties}
            />
          ))}
        </span>
        <span aria-hidden className="hero-torch pointer-events-none absolute inset-0" />
      </HeroFrame>
    </h1>
  );
}
