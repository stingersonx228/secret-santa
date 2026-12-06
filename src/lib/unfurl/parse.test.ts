import { describe, expect, it } from "vitest";
import { decodeEntities, normalizeCurrency, normalizePrice, parseProduct } from "./parse";

const base = new URL("https://shop.example/p/1");

// Сокращённая копия разметки Kaspi.kz от 06.12.2026: Organization, Product с AggregateOffer без цены, битые крошки.
const kaspi = `<html><head>
<meta property="og:title" content="Купить Смартфон Apple iPhone 15 128Gb NanoSIM&amp;#43;eSIM черный в Алматы – Магазин на Kaspi.kz">
<meta property="og:image" content="https://resources.cdn-kaspi.kz/img/m/p/h1d/hfc/86303745998878.jpg?format=gallery-large">
<meta property="product:price:amount" content="399794">
<meta property="product:price:currency" content="KZT">
<script type="application/ld+json">{"@context":"http://schema.org","@type":"Organization","name":"Kaspi Магазин"}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","image":"https://resources.cdn-kaspi.kz/img/m/p/h1d/hfc/86303745998878.jpg?format=gallery-large","brand":"Apple","name":"Смартфон Apple iPhone 15 128Gb NanoSIM&#43;eSIM черный","offers":[{"@type":"AggregateOffer","lowPrice":null},{"@type":"Offer","price":"399794","priceCurrency":"KZT"}]}</script>
<script type="application/ld+json">{"@type":"BreadcrumbList"} }</script>
</head><body></body></html>`;

describe("parseProduct", () => {
  it("берёт товар Kaspi из JSON-LD и раскодирует сущности", () => {
    expect(parseProduct(kaspi, base)).toEqual({
      title: "Смартфон Apple iPhone 15 128Gb NanoSIM+eSIM черный",
      image_url: "https://resources.cdn-kaspi.kz/img/m/p/h1d/hfc/86303745998878.jpg?format=gallery-large",
      price: 399794,
      currency: "KZT",
      brand: "Apple",
      specs: [],
      source: "jsonld",
    });
  });

  it("достаёт товар из @graph с характеристиками, относительной картинкой и брендом-объектом", () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],"name":"Термос 0,5 л",
      "image":[{"@type":"ImageObject","url":"/img/t.jpg"}],"brand":{"@type":"Brand","name":"Stanley"},
      "offers":{"@type":"Offer","priceSpecification":{"price":"12 990","priceCurrency":"₸"}},
      "additionalProperty":[{"name":"Объём","value":"0,5 л"},{"name":"Цвет","value":["зелёный","чёрный"]}]}]}</script>`;
    expect(parseProduct(html, base)).toMatchObject({
      title: "Термос 0,5 л",
      image_url: "https://shop.example/img/t.jpg",
      price: 12990,
      currency: "KZT",
      brand: "Stanley",
      specs: [{ name: "Объём", value: "0,5 л" }, { name: "Цвет", value: "зелёный, чёрный" }],
      source: "jsonld",
    });
  });

  it("понимает microdata", () => {
    const html = `<div itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Книга «Сто лет»</h1>
      <img itemprop="image" src="//cdn.example/b.png"><span itemprop="price" content="4500.00">4 500</span>
      <meta itemprop="priceCurrency" content="KZT"></div>`;
    expect(parseProduct(html, base)).toMatchObject({ title: "Книга «Сто лет»", image_url: "https://cdn.example/b.png", price: 4500, currency: "KZT", source: "microdata" });
  });

  it("опускается до OpenGraph, цену и валюту берёт из одного источника", () => {
    const html = `<meta property="og:title" content="Плед"><meta property="og:image" content="https://cdn.example/p.jpg">
      <meta property="product:price:amount" content="2 499,90"><meta property="product:price:currency" content="RUB">`;
    expect(parseProduct(html, base)).toMatchObject({ title: "Плед", price: 2499.9, currency: "RUB", brand: null, source: "og" });
  });

  it("не выдумывает товар: страница без разметки и заглушка антибота дают null", () => {
    expect(parseProduct("<title>Доступ ограничен</title><p>Подтвердите, что вы не робот</p>", base)).toBeNull();
  });

  it("отбрасывает javascript: в картинке", () => {
    const html = `<meta property="og:title" content="Х"><meta property="og:image" content="javascript:alert(1)">`;
    expect(parseProduct(html, base)?.image_url).toBeNull();
  });
});

describe("нормализация", () => {
  it.each([
    ["399794", 399794], ["12 990 ₸", 12990], ["1 299,90", 1299.9], ["1,299.90", 1299.9], ["1.299.000", 1299000],
    ["49.5", 49.5], [49.5, 49.5], ["бесплатно", null], [-5, null], [null, null],
  ])("цена %s → %s", (input, expected) => expect(normalizePrice(input)).toBe(expected));

  it.each([["kzt", "KZT"], ["₸", "KZT"], ["руб.", "RUB"], ["RUR", "RUB"], ["$", "USD"], ["€", "EUR"], ["??", null]])(
    "валюта %s → %s",
    (input, expected) => expect(normalizeCurrency(input)).toBe(expected),
  );

  it("раскодирует двойные сущности", () => expect(decodeEntities("A&amp;#43;B &quot;x&quot;")).toBe('A+B "x"'));
});

describe("цена ноль", () => {
  it("не считается ценой", () => {
    const html = `<meta property="og:title" content="Интернет-магазин"><meta property="product:price:amount" content="0"><meta property="product:price:currency" content="KZT">`;
    expect(parseProduct(html, base)).toMatchObject({ price: null, currency: null });
  });
});
