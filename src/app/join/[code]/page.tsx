import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AppHeader } from "@/components/AppHeader";
import { JoinButton } from "@/components/groups/JoinButton";
import { GiftIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { StateMessage } from "@/components/ui/StateMessage";
import { requireUser } from "@/lib/auth";
import { errorCode } from "@/lib/errors";

export default async function JoinCodePage({ params }: PageProps<"/join/[code]">) {
  const code = decodeURIComponent((await params).code).replace(/[\s-]/g, "").toUpperCase();
  const { supabase } = await requireUser(`/join/${code}`);
  const t = await getTranslations("groups");
  const te = await getTranslations("errors");
  const { data, error } = await supabase.rpc("get_invite_preview", { p_code: code });
  const preview = data?.[0];

  let body;
  if (error || !preview) {
    body = <StateMessage tone="error" title={te(errorCode(error))} action={<Link href="/groups" className={buttonClasses("secondary")}>{t("backToGroups")}</Link>} />;
  } else if (preview.already_member) {
    body = <StateMessage icon={<GiftIcon className="size-6" />} title={t("alreadyMember", { name: preview.name })}
      action={<Link href={`/groups/${preview.group_id}`} className={buttonClasses("primary")}>{t("openGroup")}</Link>} />;
  } else if (preview.status !== "open") {
    body = <StateMessage tone="error" title={te("JOIN_CLOSED")} action={<Link href="/groups" className={buttonClasses("secondary")}>{t("backToGroups")}</Link>} />;
  } else {
    body = (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-gold-soft text-gold-text"><GiftIcon className="size-6" /></span>
        <p className="text-muted">{t("invitedTo")}</p>
        <h1 className="text-3xl font-extrabold text-pine">{preview.name}</h1>
        <p className="text-muted">{t("membersCount", { count: preview.member_count })}</p>
        <JoinButton code={code} />
      </div>
    );
  }

  return (
    <>
      <AppHeader />
      <main className="app-rise mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pt-4 pb-16">
        <Card>{body}</Card>
      </main>
    </>
  );
}
