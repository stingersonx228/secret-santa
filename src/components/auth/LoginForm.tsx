"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { createClient } from "@/lib/supabase/client";

const HEROES = [
  { id: "tomiris", ru: "Томирис", en: "Tomiris", role: "organizer" },
  { id: "askhat", ru: "Асхат", en: "Askhat" },
  { id: "malika", ru: "Малика", en: "Malika" },
  { id: "ilyas", ru: "Ильяс", en: "Ilyas" },
  { id: "aisulu", ru: "Айсулу", en: "Aisulu" },
  { id: "rustem", ru: "Рустем", en: "Rustem" },
] as const;

const emailSchema = z.email();
const codeSchema = z.string().regex(/^\d{6,10}$/);

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth");
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const done = () => {
    router.replace(next);
    router.refresh();
  };

  const sendCode = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) return setError(t("emailInvalid"));
    setError(null);
    setPending("email");
    const { error: err } = await createClient().auth.signInWithOtp({ email: parsed.data, options: { shouldCreateUser: true } });
    setPending(null);
    if (err) return setError(err.status === 429 ? t("tooManyCodes") : t("sendFailed"));
    setEmail(parsed.data);
    setStep("code");
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    const token = code.replace(/\s/g, "");
    if (!codeSchema.safeParse(token).success) return setError(t("codeInvalid"));
    setError(null);
    setPending("code");
    const { error: err } = await createClient().auth.verifyOtp({ email, token, type: "email" });
    // При успехе кнопки заняты до перехода: повторная отправка уже использованного кода показывала «неверный код».
    if (err) {
      setPending(null);
      return setError(t("codeWrong"));
    }
    done();
  };

  const demo = async (hero: string) => {
    setError(null);
    setPending(hero);
    const res = await fetch("/api/demo/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hero }),
    }).catch(() => null);
    // При успехе кнопки героев заняты до перехода: клик по другому герою, пока грузится страница, менял сессию на лету.
    if (!res?.ok) {
      setPending(null);
      return setError(t("demoFailed"));
    }
    done();
  };

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        {next.startsWith("/join") ? <p className="font-semibold text-amber">{t("joinHint")}</p> : null}
        {step === "email" ? (
          <form onSubmit={sendCode} className="flex flex-col gap-4" noValidate>
            <Field
              label={t("emailLabel")}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={error ?? undefined}
              required
            />
            <Button type="submit" loading={pending === "email"}>{t("sendCode")}</Button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-4" noValidate>
            <p className="text-ink">{t("codeSent", { email })}</p>
            <Field
              label={t("codeLabel")}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              error={error ?? undefined}
              required
            />
            <Button type="submit" loading={pending === "code"}>{t("verify")}</Button>
            <Button variant="ghost" onClick={() => { setStep("email"); setCode(""); setError(null); }}>{t("changeEmail")}</Button>
            <p className="text-sm text-muted">{t("spamHint")}</p>
          </form>
        )}
      </Card>

      <section aria-labelledby="demo-title" className="flex flex-col gap-3">
        <h2 id="demo-title" className="text-xl font-bold text-ink">{t("demoTitle")}</h2>
        <p className="text-sm text-muted">{t("demoText")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {HEROES.map((hero) => (
            <Button key={hero.id} variant="secondary" loading={pending === hero.id} disabled={pending !== null} onClick={() => demo(hero.id)}>
              {/* flex-wrap: подпись «организатор» (в казахском длинная) уходит на вторую строку, а не вылезает из кнопки. */}
              <span className="flex min-w-0 flex-wrap items-baseline justify-center gap-x-1.5 py-1.5 text-center leading-tight">
                {locale === "en" ? hero.en : hero.ru}
                {"role" in hero ? <span className="text-sm font-normal text-muted">· {t("organizer")}</span> : null}
              </span>
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
