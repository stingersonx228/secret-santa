// Картинки вишлиста лежат только у нас: публичный бакет wishlist, папка владельца, случайное имя.
// Любой другой адрес не показываем: браузер дарителя не должен ходить на сервер, который выбрал получатель.

const PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/wishlist/`;

/** Путь файла в бакете для нашего адреса, иначе null. */
export function wishlistImagePath(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(PREFIX)) return null;
  const path = url.slice(PREFIX.length);
  return /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path) ? path : null;
}

/** Адрес можно отдать в <img>: только наш бакет. */
export const isOwnWishlistImage = (url: string | null | undefined) => wishlistImagePath(url) !== null;
