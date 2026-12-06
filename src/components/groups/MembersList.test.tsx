import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import ru from "../../../messages/ru.json";
import { MembersList } from "./MembersList";

const members = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    member_id: `m${i}`,
    display_name: i === 37 ? "Айгерим Нурланова" : `Сотрудник ${i}`,
    avatar_url: null,
    role: i === 0 ? "organizer" : "participant",
    status: "active",
    wishlist_filled: i % 2 === 0,
    is_me: i === 0,
  }));

const renderList = (n: number) =>
  render(
    <NextIntlClientProvider locale="ru" messages={ru}>
      <h2 id="t">Участники</h2>
      <MembersList groupId="g" members={members(n)} organizer={false} open labelledBy="t" />
    </NextIntlClientProvider>,
  );

const rows = () => within(screen.getByRole("list", { name: "Участники" })).getAllByRole("listitem");

describe("MembersList", () => {
  it("small group: everyone, no search, no toggle", () => {
    renderList(12);
    expect(rows()).toHaveLength(12);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("big group: first 20, then everyone on demand", () => {
    renderList(200);
    expect(rows()).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: "Показать всех (200)" }));
    expect(rows()).toHaveLength(200);
    fireEvent.click(screen.getByRole("button", { name: "Свернуть" }));
    expect(rows()).toHaveLength(20);
  });

  it("search finds people beyond the first 20, case-insensitive", () => {
    renderList(200);
    fireEvent.change(screen.getByRole("searchbox", { name: "Поиск по имени" }), { target: { value: "айгерим" } });
    expect(rows()).toHaveLength(1);
    expect(screen.getByText("Айгерим Нурланова")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "нет такого" } });
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("Никого не нашли по запросу «нет такого».")).toBeTruthy();
  });
});
