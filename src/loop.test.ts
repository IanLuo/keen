import { describe, expect, it } from "vitest";
import sample from "../packs/sample.json";
import { dismissRequest, focusedUnderline } from "./decisions";
import { intentFor } from "./keys";
import { matchPaste } from "./match";
import { initialState, reduce, visibleMatches, type State } from "./reduce";
import type { Card } from "./types";

const cards = sample.cards as Card[];
const demo = "Please break it into steps and give examples.";

function boot(extra?: Partial<State>): State {
  return { ...reduce(initialState, { type: "cache", cards, revision: "rev-1" }), ...extra };
}

describe("selection-or-empty", () => {
  it("injects a selection instead of whatever was already in the field", () => {
    const clipboard = "do not ingest this";
    const state = reduce(boot({ paste: clipboard }), {
      type: "summon",
      text: demo,
      hadSelection: true,
      cards,
      revision: "rev-1",
    });
    expect(state.paste).toBe(demo);
    expect(state.hadSelection).toBe(true);
    expect(state.paste).not.toBe(clipboard);
  });

  it("opens empty when nothing is selected", () => {
    const clipboard = "do not ingest this";
    const state = reduce(boot({ paste: clipboard }), {
      type: "summon",
      text: "",
      hadSelection: false,
      cards,
      revision: "rev-1",
    });
    expect(state.paste).toBe("");
    expect(state.paste).not.toBe(clipboard);
    expect(state.hadSelection).toBe(false);
  });

  it("refocus keeps the draft", () => {
    const state = reduce(boot({ paste: demo }), { type: "refocus" });
    expect(state.paste).toBe(demo);
  });
});

describe("stub pack match", () => {
  it("matches the demo sentence to decompose and few-shot", () => {
    expect(matchPaste(demo, cards).map((match) => match.term)).toEqual(["decompose", "few-shot"]);
  });
});

describe("tab, apply, trail", () => {
  it("focuses a row, applies it, and records a trail", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    expect(intentFor({ key: "Tab" }, { cursor: state.cursor, canUndoApply: false })).toEqual({
      type: "tab",
      shift: false,
    });
    state = reduce(state, { type: "tab", shift: false });
    expect(state.cursor).toBe(0);
    expect(visibleMatches(state)[0]?.term).toBe("decompose");
    expect(state.trail).toEqual([]);
    state = reduce(state, { type: "apply" });
    expect(state.paste).toBe("Please decompose and give examples.");
    expect(state.trail).toHaveLength(1);
    expect(state.trail[0]).toMatchObject({ bad: "break it into steps", good: "decompose" });
  });
});

describe("focused underline", () => {
  it("marks only the focused span", () => {
    const matches = matchPaste(demo, cards);
    expect(focusedUnderline(null)).toBeNull();
    expect(focusedUnderline(matches[0] ?? null)).toEqual({
      start: matches[0]?.start,
      end: matches[0]?.end,
    });
    const focused = matches[1] ?? null;
    const underline = focusedUnderline(focused);
    const marked = matches.filter((match) => underline && match.start === underline.start && match.end === underline.end);
    expect(marked.map((match) => match.term)).toEqual(["few-shot"]);
  });
});

describe("copy-back and dismiss", () => {
  it("⌘Enter commits the sharpened text and replaces a captured selection", () => {
    let state = reduce(boot({ hadSelection: true }), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "apply" });
    const sharpened = state.paste;
    expect(intentFor({ key: "Enter", metaKey: true }, { cursor: -1, canUndoApply: true })).toEqual({
      type: "commit",
    });
    state = reduce(state, { type: "commit" });
    expect(state.paste).toBe(sharpened);
    expect(dismissRequest(state)).toEqual({
      mode: "commit",
      text: sharpened,
      replaceSelection: true,
    });
  });

  it("⌘Enter copies without replacing when summon had no selection", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "apply" });
    state = reduce(state, { type: "commit" });
    expect(dismissRequest(state)).toEqual({
      mode: "commit",
      text: state.paste,
      replaceSelection: false,
    });
  });

  it("Esc dismisses without copy-back and keeps the draft", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "apply" });
    const sharpened = state.paste;
    expect(intentFor({ key: "Escape" }, { cursor: 0, canUndoApply: true })).toEqual({ type: "abort" });
    state = reduce(state, { type: "abort" });
    expect(state.paste).toBe(sharpened);
    expect(dismissRequest(state)).toEqual({
      mode: "abort",
      text: sharpened,
      replaceSelection: false,
    });
  });
});
