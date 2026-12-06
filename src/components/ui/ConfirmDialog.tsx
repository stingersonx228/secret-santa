"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "./Button";

export type ConfirmOptions = {
  /** Вопрос целиком: «Провести жеребьёвку? Отменить нельзя». */
  title: string;
  /** Подпись кнопки действия: глагол, а не «ОК». */
  confirmLabel: string;
  text?: string;
  danger?: boolean;
  /** Для необратимого: действие станет доступно, только когда введён этот текст (например, название группы). */
  requireText?: string;
  requireLabel?: string;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

/**
 * Своё окно подтверждения вместо window.confirm и window.prompt. Нативный <dialog> даёт фокус внутри окна,
 * закрытие по Esc и затемнение фона. Использование: const [confirm, dialog] = useConfirm(); if (!(await confirm({...}))) return;
 */
export function useConfirm(): [(options: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  );
  const close = (ok: boolean) => {
    pending?.resolve(ok);
    setPending(null);
  };
  return [confirm, pending ? <ConfirmDialog key={pending.title} options={pending} onClose={close} /> : null];
}

function ConfirmDialog({ options, onClose }: { options: ConfirmOptions; onClose: (ok: boolean) => void }) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const inputId = useId();
  const [typed, setTyped] = useState("");
  const ready = !options.requireText || typed.trim() === options.requireText;
  // Закрываем штатно, а не только убираем из DOM: close() возвращает фокус на кнопку, открывшую окно.
  // Без этого после Esc или «Отмена» фокус улетал в начало страницы.
  const finish = (ok: boolean) => {
    ref.current?.close();
    onClose(ok);
  };

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      onClick={(e) => {
        // Клик по затемнению вокруг окна закрывает его, как в привычных диалогах.
        if (e.target === e.currentTarget) finish(false);
      }}
      className="confirm-dialog m-auto w-[min(92vw,26rem)] rounded-(--radius-card) bg-night-raised p-0 text-snow ring-1 ring-wire-strong backdrop:bg-night/75 backdrop:backdrop-blur-[2px]"
    >
      <form
        method="dialog"
        className="flex flex-col gap-4 p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) finish(true);
        }}
      >
        <h2 id={titleId} className="text-lg leading-snug font-bold text-balance">{options.title}</h2>
        {options.text ? <p className="text-sm text-frost">{options.text}</p> : null}
        {options.requireText ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={inputId} className="text-sm text-frost">{options.requireLabel}</label>
            <input
              id={inputId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoFocus
              autoComplete="off"
              className="min-h-12 rounded-(--radius-control) bg-night px-4 text-base text-snow ring-1 ring-inset ring-wire-strong focus:ring-2 focus:ring-amber focus:outline-none"
            />
          </div>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => finish(false)} autoFocus={!options.requireText}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant={options.danger ? "danger" : "primary"} disabled={!ready}>
            {options.confirmLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
