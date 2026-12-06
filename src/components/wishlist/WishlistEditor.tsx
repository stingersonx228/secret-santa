"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";

type Item = { id: string; title: string; url: string | null; comment: string | null; price_text: string | null };

const optional = (max: number) => z.string().trim().max(max).transform((s) => (s === "" ? null : s));

export function WishlistEditor({ memberId, doNotGift, sizes, items }: { memberId: string; doNotGift: string; sizes: string; items: Item[] }) {
  const t = useTranslations("wishlist");
  const errorText = useErrorText();
  const router = useRouter();
  const supabase = createClient();

  const [about, setAbout] = useState({ doNotGift, sizes });
  const [aboutState, setAboutState] = useState<{ pending: boolean; msg: string | null; error: boolean }>({ pending: false, msg: null, error: false });
  const [draft, setDraft] = useState({ title: "", url: "", price: "", comment: "" });
  const [draftErrors, setDraftErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const itemSchema = z.object({
    title: z.string().trim().min(1, t("titleRequired")).max(120, t("titleTooLong")),
    url: optional(2000).refine((u) => u === null || /^https?:\/\//i.test(u), t("urlInvalid")),
    price: optional(40),
    comment: optional(500),
  });

  const saveAbout = async (event: FormEvent) => {
    event.preventDefault();
    if (about.doNotGift.length > 1000 || about.sizes.length > 500) return setAboutState({ pending: false, msg: t("tooLong"), error: true });
    setAboutState({ pending: true, msg: null, error: false });
    const { error } = await supabase.from("wishlists").update({ do_not_gift: about.doNotGift.trim(), sizes: about.sizes.trim() }).eq("member_id", memberId);
    setAboutState({ pending: false, msg: error ? errorText(error) : t("saved"), error: Boolean(error) });
    if (!error) router.refresh();
  };

  const addItem = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = itemSchema.safeParse(draft);
    if (!parsed.success) return setDraftErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
    setDraftErrors({});
    setAdding(true);
    const { error } = await supabase.from("wishlist_items").insert({
      member_id: memberId,
      title: parsed.data.title,
      url: parsed.data.url,
      price_text: parsed.data.price,
      comment: parsed.data.comment,
      position: items.length,
    });
    setAdding(false);
    if (error) return setDraftErrors({ title: errorText(error) });
    setDraft({ title: "", url: "", price: "", comment: "" });
    router.refresh();
  };

  const removeItem = async (id: string) => {
    setBusyId(id);
    setListError(null);
    const { error } = await supabase.from("wishlist_items").delete().eq("id", id);
    setBusyId(null);
    if (error) return setListError(errorText(error));
    router.refresh();
  };

  return (
    <>
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-ink">{t("itemsTitle")}</h2>
        {items.length === 0 ? <p className="text-muted">{t("itemsEmpty")}</p> : (
          <ul className="flex flex-col divide-y divide-line">
            {items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold break-words text-ink">{item.title}</p>
                  {item.price_text ? <p className="text-sm text-muted">{item.price_text}</p> : null}
                  {item.comment ? <p className="text-sm break-words whitespace-pre-wrap text-muted">{item.comment}</p> : null}
                  {item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="block truncate text-sm font-semibold text-pine underline">{item.url}</a> : null}
                </div>
                <Button variant="ghost" className="min-h-10 px-3 text-sm text-berry" loading={busyId === item.id} onClick={() => removeItem(item.id)}>{t("remove")}</Button>
              </li>
            ))}
          </ul>
        )}
        {listError ? <p role="alert" className="text-sm text-berry">{listError}</p> : null}

        <form onSubmit={addItem} className="flex flex-col gap-3 border-t border-line pt-4" noValidate>
          <h3 className="font-bold text-ink">{t("addTitle")}</h3>
          <Field label={t("itemTitle")} value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} error={draftErrors.title} placeholder={t("itemTitlePlaceholder")} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("itemUrl")} type="url" inputMode="url" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} error={draftErrors.url} placeholder="https://" />
            <Field label={t("itemPrice")} value={draft.price} maxLength={40} onChange={(e) => setDraft({ ...draft, price: e.target.value })} error={draftErrors.price} />
          </div>
          <Field label={t("itemComment")} value={draft.comment} maxLength={500} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} error={draftErrors.comment} />
          <Button type="submit" variant="secondary" loading={adding}>{t("add")}</Button>
        </form>
      </Card>

      <Card>
        <form onSubmit={saveAbout} className="flex flex-col gap-4" noValidate>
          <TextArea label={t("doNotGift")} hint={t("doNotGiftHint")} maxLength={1000} value={about.doNotGift} onChange={(e) => setAbout({ ...about, doNotGift: e.target.value })} />
          <TextArea label={t("sizes")} hint={t("sizesHint")} maxLength={500} value={about.sizes} onChange={(e) => setAbout({ ...about, sizes: e.target.value })} />
          <Button type="submit" loading={aboutState.pending}>{t("save")}</Button>
          {aboutState.msg ? <p role={aboutState.error ? "alert" : "status"} className={aboutState.error ? "text-sm text-berry" : "text-sm text-pine"}>{aboutState.msg}</p> : null}
        </form>
      </Card>
    </>
  );
}
