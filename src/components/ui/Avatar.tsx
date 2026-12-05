import { cn } from "./cn";

/** Аватар: картинка или первая буква имени. Ушедшие участники без имени показываются «?». */
export function Avatar({ name, url, size = "md" }: { name: string | null; url: string | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-16 text-2xl" : "size-10 text-base";
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- аватары лежат в публичном Storage, оптимизатор не нужен
    return <img src={url} alt="" className={cn("rounded-full object-cover ring-1 ring-line", box)} />;
  }
  return (
    <span aria-hidden className={cn("grid place-items-center rounded-full bg-pine-soft font-bold text-pine", box)}>
      {(name?.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
