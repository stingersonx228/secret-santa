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
};

export function GroupTabs({ groupId, status, role, hasAssignment }: Props) {
  const t = useTranslations("game");
  const pathname = usePathname();

  const tab = (href: string, label: string) => (
    <Link
      key={href}
      href={href}
      className={cn(
        "flex-shrink-0 px-4 py-3 text-sm font-semibold transition-colors",
        pathname === href
          ? "border-b-2 border-pine text-pine"
          : "text-muted hover:text-pine",
      )}
    >
      {label}
    </Link>
  );

  const drawn = status === "drawn";

  return (
    <nav className="border-b border-line bg-paper">
      <div className="mx-auto flex max-w-2xl overflow-x-auto">
        {!drawn && role === "organizer" && tab(`/groups/${groupId}/draw`, t("tabDraw"))}
        {drawn && hasAssignment && tab(`/groups/${groupId}/gift`, t("tabGift"))}
        {drawn && tab(`/groups/${groupId}/santa`, t("tabSanta"))}
        {drawn && role === "organizer" && tab(`/groups/${groupId}/progress`, t("tabProgress"))}
        {drawn && tab(`/groups/${groupId}/reveal`, t("tabReveal"))}
      </div>
    </nav>
  );
}
