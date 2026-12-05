"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui/cn";

type Props = {
  groupId: string;
  status: string;
  role: string;
  hasAssignment: boolean;
  unreadChat?: number;
};

export function GroupTabs({ groupId, status, role, hasAssignment, unreadChat = 0 }: Props) {
  const t = useTranslations("game");
  const pathname = usePathname();

  const tab = (href: string, label: string, badge?: number) => {
    const active = pathname.startsWith(href);
    return (
      <Link
        key={href}
        href={href}
        className={cn(
          "relative flex-shrink-0 px-4 py-3 text-sm font-semibold transition-colors",
          active ? "border-b-2 border-pine text-pine" : "text-muted hover:text-pine",
        )}
      >
        {label}
        {badge != null && badge > 0 && (
          <span className="absolute -top-0.5 right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-berry text-cream text-[10px] font-bold px-1">
            {badge > 99 ? "99+" : badge}
          </span>
        )}
      </Link>
    );
  };

  const drawn = status === "drawn";

  return (
    <nav className="border-b border-line bg-paper" aria-label="Навигация по группе">
      <div className="mx-auto flex max-w-2xl overflow-x-auto">
        {!drawn && role === "organizer" && tab(`/groups/${groupId}/draw`, t("tabDraw"))}
        {drawn && hasAssignment && tab(`/groups/${groupId}/gift`, t("tabGift"))}
        {drawn && tab(`/groups/${groupId}/santa`, t("tabSanta"), unreadChat)}
        {drawn && role === "organizer" && tab(`/groups/${groupId}/progress`, t("tabProgress"))}
        {drawn && tab(`/groups/${groupId}/reveal`, t("tabReveal"))}
      </div>
    </nav>
  );
}
