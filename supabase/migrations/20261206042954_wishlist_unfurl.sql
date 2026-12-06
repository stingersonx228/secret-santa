-- Бонус 2 «Товар по ссылке»: карточка товара подтягивается из магазина (/api/unfurl), участник её правит и сохраняет.
-- Поля пишет сам участник через свои RLS-политики items_insert/items_update, проверки тут: последний рубеж.
alter table public.wishlist_items
  add column price numeric(14, 2) check (price is null or (price > 0 and price <= 999999999999)),
  add column currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  add column brand text check (brand is null or char_length(btrim(brand)) between 1 and 80),
  add column specs jsonb check (
    specs is null or (
      jsonb_typeof(specs) = 'array'
      and jsonb_array_length(specs) <= 6
      and octet_length(specs::text) <= 2000
    )
  );

-- Цена числом и валюта идут парой: «399794» без валюты нельзя сравнить с бюджетом.
alter table public.wishlist_items
  add constraint wishlist_items_price_currency check ((price is null) = (currency is null));
