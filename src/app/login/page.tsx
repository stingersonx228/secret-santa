import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { WoodTitle } from "@/components/WoodTitle";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeNext } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("auth"))("title") };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const raw = (await searchParams).next;
  const next = safeNext(typeof raw === "string" ? raw : null);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect(next);
  const t = await getTranslations("auth");
  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <div>
          <WoodTitle>{t("title")}</WoodTitle>
          <p className="mt-4 text-muted">{t("lead")}</p>
        </div>
        <LoginForm next={next} />
      </main>
    </>
  );
}
