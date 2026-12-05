"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui/cn";

type Props = { groupId: string; status: string; role: string; hasAssignment: boolean };

/** Вкладки группы для обеих полос: B1 (группа, вишлист, исключения, настройки) и B2 (игра). */
export function GroupNav({ groupId, status, role, hasAssignment }: Props) {
  const t = useTranslations("groupNav");
  const pathname = usePathname();
  const base = `/groups/${groupId}`;
  const drawn = status === "drawn";
  const organizer = role === "organizer";
  const tabs: Array<[string, string, boolean]> = [
    [base, t("overview"), true],
    [`${base}/wishlist`, t("wishlist"), true],
    [`${base}/exclusions`, t("exclusions"), organizer && !drawn],
    [`${base}/draw`, t("draw"), organizer && !drawn],
    [`${base}/gift`, t("gift"), drawn && hasAssignment],
    [`${base}/santa`, t("santa"), drawn],
    [`${base}/progress`, t("progress"), drawn && organizer],
    [`${base}/reveal`, t("reveal"), drawn],
    [`${base}/settings`, t("settings"), organizer],
  ];
  return (
    <nav aria-label={t("label")} className="border-b border-line">
      <ul className="mx-auto flex max-w-3xl overflow-x-auto px-2 sm:px-4">
        {tabs.filter(([, , show]) => show).map(([href, label]) => {
          const active = href === base ? pathname === base : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 shrink-0 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors",
                  active ? "border-pine text-pine" : "border-transparent text-muted hover:text-pine",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
