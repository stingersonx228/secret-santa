import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ListIcon, LockIcon, UsersIcon } from "@/components/icons";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default async function HomePage() {
  const t = await getTranslations("home");

  const steps: Array<{ icon: ReactNode; title: string; text: string }> = [
    { icon: <UsersIcon aria-hidden />, title: t("step1Title"), text: t("step1Text") },
    { icon: <ListIcon aria-hidden />, title: t("step2Title"), text: t("step2Text") },
    { icon: <LockIcon aria-hidden />, title: t("step3Title"), text: t("step3Text") },
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-4 pt-6 pb-16 sm:px-6 sm:pt-12">
        <section className="relative overflow-hidden rounded-[2rem] bg-pine px-6 py-12 text-cream shadow-lift sm:px-12 sm:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-5 w-4 bg-berry/90 sm:right-20 sm:w-8"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-1/2 h-6 -translate-y-1/2 bg-berry/90 opacity-0 sm:opacity-100 sm:h-8"
            style={{ maskImage: "linear-gradient(to right, transparent calc(100% - 14rem), black calc(100% - 14rem))" }}
          />
          <div className="relative max-w-2xl pr-8 sm:pr-56">
            <h1 className="text-4xl leading-tight font-extrabold sm:text-5xl">{t("title")}</h1>
            <p className="mt-5 text-lg leading-relaxed text-cream/85">{t("lead")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/groups" className={buttonClasses("secondary", "lg")}>{t("ctaStart")}</Link>
              <Link href="/login" className={buttonClasses("ghost", "lg", "text-cream hover:bg-pine-dark")}>{t("ctaDemo")}</Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="steps-title" className="flex flex-col gap-5">
          <h2 id="steps-title" className="text-3xl font-bold text-ink">
            {t("stepsTitle")}
          </h2>
          <ol className="grid gap-4 sm:grid-cols-3">
            {steps.map((step, index) => (
              <li key={step.title}>
                <Card className="flex h-full flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-full bg-gold-soft text-gold-text">
                      {step.icon}
                    </span>
                    <span aria-hidden className="font-display text-3xl font-bold text-line-strong">
                      {index + 1}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-pine">{step.title}</h3>
                  <p className="leading-relaxed text-muted">{step.text}</p>
                </Card>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </>
  );
}
