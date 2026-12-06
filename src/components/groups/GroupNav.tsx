"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";

type Props = { groupId: string; status: string; role: string; hasAssignment: boolean; unreadGift?: number; unreadSanta?: number };

/** Вкладки группы для обеих полос: B1 (группа, вишлист, исключения, настройки) и B2 (игра). */
export function GroupNav({ groupId, status, role, hasAssignment, unreadGift = 0, unreadSanta = 0 }: Props) {
  const t = useTranslations("groupNav");
  const pathname = usePathname();
  const base = `/groups/${groupId}`;
  const drawn = status === "drawn";
  const organizer = role === "organizer";
  const listRef = useRef<HTMLUListElement>(null);
  // Какие края ленты вкладок уходят за экран: там рисуем затухание, чтобы было видно, что лента листается.
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const update = () =>
      setEdges({ start: el.scrollLeft > 4, end: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    // Активная вкладка (например «Раскрытие» в конце ленты) всегда на виду.
    const active = el.querySelector<HTMLElement>('[aria-current="page"]');
    if (active) el.scrollLeft = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
    const frame = requestAnimationFrame(update);
    el.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [pathname]);

  const fade = 28;
  const mask = `linear-gradient(to right, ${edges.start ? "transparent" : "#000"} 0, #000 ${fade}px, #000 calc(100% - ${fade}px), ${edges.end ? "transparent" : "#000"} 100%)`;
  // [ссылка, подпись, показывать, непрочитанные]
  const tabs: Array<[string, string, boolean, number]> = [
    [base, t("overview"), true, 0],
    [`${base}/wishlist`, t("wishlist"), true, 0],
    [`${base}/pool`, t("pool"), true, 0],
    [`${base}/exclusions`, t("exclusions"), organizer && !drawn, 0],
    [`${base}/draw`, t("draw"), organizer && !drawn, 0],
    [`${base}/gift`, t("gift"), drawn && hasAssignment, unreadGift],
    [`${base}/santa`, t("santa"), drawn, unreadSanta],
    [`${base}/progress`, t("progress"), drawn && organizer, 0],
    [`${base}/reveal`, t("reveal"), drawn, 0],
    [`${base}/settings`, t("settings"), organizer, 0],
  ];

  return (
    <nav aria-label={t("label")} className="border-b border-line">
      <ul
        ref={listRef}
        className="mx-auto flex max-w-3xl overflow-x-auto [scrollbar-width:none] px-2 sm:px-4 [&::-webkit-scrollbar]:hidden"
        style={{ maskImage: mask, WebkitMaskImage: mask }}
      >
        {tabs.filter(([, , show]) => show).map(([href, label, , unread]) => {
          const active = href === base ? pathname === base : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-12 shrink-0 items-center border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors",
                  active ? "border-pine text-pine" : "border-transparent text-muted hover:text-pine",
                )}
              >
                {label}
                {unread > 0 && !active ? (
                  <>
                    <span aria-hidden className="ml-1.5 grid min-w-5 place-items-center rounded-full bg-berry px-1 text-xs font-bold text-amber-ink">
                      {unread > 99 ? "99+" : unread}
                    </span>
                    <span className="sr-only">, {t("unread", { count: unread })}</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
