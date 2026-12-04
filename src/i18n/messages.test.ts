import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import kk from "../../messages/kk.json";
import ru from "../../messages/ru.json";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

const catalogs = { ru: flatten(ru), kk: flatten(kk), en: flatten(en) };
const reference = Object.keys(catalogs.ru).sort();

describe("translation catalogs", () => {
  it.each(Object.entries(catalogs))("%s has exactly the same keys as ru", (_, catalog) => {
    expect(Object.keys(catalog).sort()).toEqual(reference);
  });

  it.each(Object.entries(catalogs))("%s has no empty strings", (_, catalog) => {
    const empty = Object.entries(catalog).filter(([, v]) => v.trim() === "");
    expect(empty).toEqual([]);
  });

  it("kk is actually Kazakh, not a copy of ru", () => {
    const identical = reference.filter(
      (key) => !key.startsWith("locale.") && catalogs.kk[key] === catalogs.ru[key],
    );
    expect(identical).toEqual([]);
  });
});
