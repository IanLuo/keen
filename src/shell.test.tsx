/** @vitest-environment happy-dom */
import { act, render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

const demo = "Please break it into steps and give examples.";

function press(key: string, extra: Partial<KeyboardEventInit> = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra }));
  });
}

describe("shell layout", () => {
  it("underlines only the focused span and puts the trail under the list", async () => {
    render(<App />);
    await waitFor(() => {
      expect(window.__KEEN_TEST__).toBeDefined();
      expect(window.__KEEN_TEST__?.state().cards.length).toBeGreaterThan(0);
    });

    act(() => window.__KEEN_TEST__?.summon(demo, true));
    expect(document.querySelectorAll(".layer mark")).toHaveLength(0);

    press("Tab");
    const marks = [...document.querySelectorAll(".layer mark.on")];
    expect(marks.map((mark) => mark.textContent)).toEqual(["break it into steps"]);

    press("Enter");
    const order = [...document.querySelectorAll("[data-testid=paste], [data-testid=match-list], [data-testid=trail]")].map(
      (node) => node.getAttribute("data-testid"),
    );
    expect(order).toEqual(["paste", "match-list", "trail"]);
    expect(document.querySelector("[data-testid=trail]")?.textContent).toContain("decompose");
  });
});
