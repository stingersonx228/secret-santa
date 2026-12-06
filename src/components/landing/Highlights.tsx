import type { CSSProperties } from "react";

export type HighlightsCopy = {
  title: string;
  items: { title: string; text: string }[];
};

/** Тёплые оттенки лампочек по порядку; повторяются, если пунктов больше. */
const HUES = ["#f5b54a", "#ff7a6b", "#ffd88a", "#7fd6a4", "#d9952a"];

/** Лампочка C9 на коротком патроне. Свечение задаёт drop-shadow, мерцание лишь украшает: без анимации она просто горит. */
function GlowBulb({ hue, index }: { hue: string; index: number }) {
  return (
    <svg
      viewBox="0 0 24 40"
      width="22"
      height="36"
      className="highlight-bulb shrink-0 overflow-visible"
      style={{ "--hue": hue, animationDelay: `${index * 0.7}s` } as CSSProperties}
      aria-hidden
    >
      <rect x="8" y="0" width="8" height="10" rx="2" fill="#1a2219" />
      <path d="M12 8C5 8 2.5 16 3 23c.5 8 5.5 15 9 16 3.5-1 8.5-8 9-16 .5-7-2-15-9-15Z" fill={hue} />
      <path d="M8 16c-1.4 2.6-1.8 6-1 9" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/**
 * Полоса сильных сторон сразу после первого экрана: пять лампочек на проводе гирлянды.
 * Всё видно без прокрутки-триггеров; на телефоне это плотный список, на широком экране ряд под проводом.
 */
export function Highlights({ copy }: { copy: HighlightsCopy }) {
  return (
    <section aria-labelledby="highlights-title" className="relative mx-auto max-w-6xl px-5 pt-20 pb-4 sm:px-8 sm:pt-24">
      <h2 id="highlights-title" className="text-center text-sm font-semibold tracking-[0.14em] text-amber uppercase">
        {copy.title}
      </h2>

      <div className="relative mt-8 lg:mt-10">
        {/* Провод гирлянды провисает между лампочками; виден только в ряду на широком экране. */}
        <svg
          viewBox="0 0 100 20"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 -top-2 hidden h-6 w-full lg:block"
          aria-hidden
        >
          <path
            d="M0 4 Q5 14 10 6 Q20 18 30 6 Q40 18 50 6 Q60 18 70 6 Q80 18 90 6 Q95 14 100 4"
            fill="none"
            stroke="#3d4860"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-5 lg:gap-x-6">
          {copy.items.map((item, i) => (
            <li key={item.title} className="flex items-start gap-4 lg:flex-col lg:items-center lg:gap-3 lg:text-center">
              <GlowBulb hue={HUES[i % HUES.length]} index={i} />
              <div className="min-w-0">
                <h3 className="font-display text-xl leading-tight font-bold text-snow">{item.title}</h3>
                <p className="mt-1.5 text-[0.95rem] leading-snug text-frost">{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
