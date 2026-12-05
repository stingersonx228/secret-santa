import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Garland, wirePath, type Bulb } from "./Garland";

const bulbs: Bulb[] = [
  { id: "join", label: "Вступил — готово", state: "on", caption: "Вступил" },
  { id: "wishlist", label: "Вишлист — не заполнен", state: "off", caption: "Вишлист" },
  { id: "chat", label: "Чат — новое сообщение", state: "pulse", caption: "Чат" },
];

describe("Garland", () => {
  it("renders one bulb per item with its state", () => {
    const { container } = render(<Garland bulbs={bulbs} label="Прогресс" />);
    const states = [...container.querySelectorAll(".garland-bulb")].map((g) => g.getAttribute("data-state"));
    expect(states).toEqual(["on", "off", "pulse"]);
  });

  it("exposes accessible labels and hides the drawing", () => {
    const { container } = render(<Garland bulbs={bulbs} label="Прогресс" />);
    expect(screen.getByRole("figure", { name: "Прогресс" })).toBeTruthy();
    expect(screen.getByText("Чат — новое сообщение")).toBeTruthy();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("lights every bulb in the finale", () => {
    const { container } = render(<Garland bulbs={bulbs} label="Раскрытие" finale />);
    const lit = container.querySelectorAll(".garland-bulb.is-lit");
    expect(lit).toHaveLength(bulbs.length);
  });

  it("draws one arc per bulb", () => {
    expect(wirePath(0)).toBe("");
    expect(wirePath(3).match(/Q/g)).toHaveLength(3);
  });
});
