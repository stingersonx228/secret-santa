"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import { useErrorText } from "@/components/useErrorText";
import { createClient } from "@/lib/supabase/client";
import { wishlistImagePath } from "@/lib/storage/wishlistImage";
import { unfurledSchema, type Spec } from "@/lib/unfurl/parse";
import { WishlistItemView, type Budget, type WishlistItemData } from "./WishlistItemView";

type Item = WishlistItemData & { id: string };

// Поля карточки из магазина: пишутся вместе с идеей, участник видит их до сохранения.
type Card = { image_url: string | null; price: number | null; currency: string | null; brand: string | null; specs: Spec[] };
const NO_CARD: Card = { image_url: null, price: null, currency: null, brand: null, specs: [] };
const EMPTY_DRAFT = { title: "", url: "", price: "", comment: "" };

const optional = (max: number) => z.string().trim().max(max).transform((s) => (s === "" ? null : s));

export function WishlistEditor({ memberId, doNotGift, sizes, items, budget }: { memberId: string; doNotGift: string; sizes: string; items: Item[]; budget: Budget | null }) {
  const t = useTranslations("wishlist");
  const errorText = useErrorText();
  const router = useRouter();
  const format = useFormatter();
  const supabase = createClient();

  const [about, setAbout] = useState({ doNotGift, sizes });
  const [aboutState, setAboutState] = useState<{ pending: boolean; msg: string | null; error: boolean }>({ pending: false, msg: null, error: false });
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [card, setCard] = useState<Card>(NO_CARD);
  const [unfurl, setUnfurl] = useState<{ pending: boolean; msg: string | null; error: boolean }>({ pending: false, msg: null, error: false });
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

  // Карточка товара по ссылке: название, фото, цена, бренд, характеристики. Не вышло: форма остаётся ручной.
  const fetchCard = async (raw: string) => {
    const url = raw.trim();
    if (!/^https?:\/\/\S+$/i.test(url) || unfurl.pending) return;
    setUnfurl({ pending: true, msg: t("fetching"), error: false });
    try {
      const res = await fetch("/api/unfurl", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const parsed = unfurledSchema.safeParse((await res.json().catch(() => null))?.item);
      if (!res.ok || !parsed.success) {
        setUnfurl({ pending: false, msg: res.status === 429 ? errorText({ status: 429 }) : t("fetchFailed"), error: true });
        return;
      }
      const item = parsed.data;
      if (card.image_url && card.image_url !== item.image_url) dropImage(card.image_url);
      const priceText = item.price !== null && item.currency
        ? format.number(item.price, { style: "currency", currency: item.currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: item.price % 1 ? 2 : 0 })
        : null;
      setCard({ image_url: item.image_url, price: item.price, currency: item.currency, brand: item.brand, specs: item.specs });
      setDraft((d) => ({ ...d, url, title: item.title, price: priceText ?? d.price }));
      setDraftErrors({});
      setUnfurl({ pending: false, msg: t("fetched"), error: false });
    } catch {
      setUnfurl({ pending: false, msg: t("fetchFailed"), error: true });
    }
  };

  // Файл карточки, которую так и не сохранили, удаляем сразу: папка своя, права есть.
  const dropImage = (url: string | null) => {
    const path = wishlistImagePath(url);
    if (path) void supabase.storage.from("wishlist").remove([path]);
  };

  const clearCard = () => {
    dropImage(card.image_url);
    setCard(NO_CARD);
    setUnfurl({ pending: false, msg: null, error: false });
  };

  const hasCard = Boolean(card.image_url || card.brand || card.specs.length || card.price !== null);

  const addItem = async (event: FormEvent) => {
    event.preventDefault();
    // Пока карточка грузится, не сохраняем: ответ пришёл бы после очистки формы и вернул в неё ссылку,
    // название и уже загруженное фото, которое никуда не попадёт.
    if (unfurl.pending) return;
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
      image_url: card.image_url,
      price: card.price,
      currency: card.price !== null ? card.currency : null,
      brand: card.brand,
      specs: card.specs.length ? card.specs : null,
      position: items.length,
    });
    setAdding(false);
    if (error) return setDraftErrors({ title: errorText(error) });
    setDraft(EMPTY_DRAFT);
    setCard(NO_CARD);
    setUnfurl({ pending: false, msg: null, error: false });
    router.refresh();
  };

  const removeItem = async (id: string) => {
    setBusyId(id);
    setListError(null);
    const image = items.find((i) => i.id === id)?.image_url ?? null;
    const { error } = await supabase.from("wishlist_items").delete().eq("id", id);
    if (!error) dropImage(image);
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
              <li key={item.id} className="py-3">
                <WishlistItemView
                  item={item}
                  budget={budget}
                  action={<Button variant="ghost" className="min-h-10 shrink-0 px-3 text-sm text-berry" loading={busyId === item.id} aria-label={`${t("remove")}: ${item.title}`} onClick={() => removeItem(item.id)}>{t("remove")}</Button>}
                />
              </li>
            ))}
          </ul>
        )}
        {listError ? <p role="alert" className="text-sm text-berry">{listError}</p> : null}

        <form onSubmit={addItem} className="flex flex-col gap-3 border-t border-line pt-4" noValidate>
          <h3 className="font-bold text-ink">{t("addTitle")}</h3>
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2">
              <Field
                className="min-w-0 flex-1"
                label={t("itemUrl")}
                type="url"
                inputMode="url"
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (/^\s*https?:\/\//i.test(pasted)) void fetchCard(pasted);
                }}
                error={draftErrors.url}
                placeholder="https://kaspi.kz/shop/p/…"
              />
              <Button type="button" variant="secondary" className="shrink-0" loading={unfurl.pending} disabled={!/^https?:\/\/\S+$/i.test(draft.url.trim())} onClick={() => fetchCard(draft.url)}>
                {t("fetchFromLink")}
              </Button>
            </div>
            <div className="flex items-start justify-between gap-3">
              <p role={unfurl.error ? "alert" : "status"} className={unfurl.error ? "text-sm text-coral" : "text-sm text-frost"}>
                {unfurl.msg ?? t("linkHint")}
              </p>
              {hasCard ? (
                <button type="button" onClick={clearCard} className="min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold text-snow hover:bg-night-high">
                  {t("clearCard")}
                </button>
              ) : null}
            </div>
          </div>
          {hasCard ? (
            <WishlistItemView
              className="rounded-xl bg-night-high/60 p-3 ring-1 ring-amber/30"
              item={{ title: draft.title || "…", url: null, comment: null, price_text: draft.price || null, ...card }}
              budget={budget}
            />
          ) : null}
          <Field label={t("itemTitle")} value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} error={draftErrors.title} placeholder={t("itemTitlePlaceholder")} />
          <Field
            label={t("itemPrice")}
            value={draft.price}
            maxLength={40}
            onChange={(e) => {
              // Цену поправили руками: число из магазина больше не верно, сравнение с бюджетом убираем.
              setDraft({ ...draft, price: e.target.value });
              if (card.price !== null) setCard({ ...card, price: null, currency: null });
            }}
            error={draftErrors.price}
          />
          <Field label={t("itemComment")} value={draft.comment} maxLength={500} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} error={draftErrors.comment} />
          <Button type="submit" variant="secondary" loading={adding} disabled={unfurl.pending}>{t("add")}</Button>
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
