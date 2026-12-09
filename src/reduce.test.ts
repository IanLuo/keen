import { describe, expect, it } from "vitest";
import sample from "../packs/sample.json";
import { initialState, reduce, visibleMatches, type State } from "./reduce";
import type { Card } from "./types";

const cards = sample.cards as Card[];
const demo = "Please break it into steps and give examples.";

function boot(extra?: Partial<State>): State {
  return {
    ...reduce(initialState, { type: "cache", cards, revision: "rev-1" }),
    ...extra,
  };
}

function terms(state: State): string[] {
  return visibleMatches(state).map((match) => match.term);
}

describe("selection-or-empty", () => {
  it("injects a selection and snapshots the pack", () => {
    const state = reduce(boot({ paste: "old draft" }), {
      type: "summon",
      text: demo,
      hadSelection: true,
      cards,
      revision: "rev-1",
    });
    expect(state.paste).toBe(demo);
    expect(state.hadSelection).toBe(true);
    expect(terms(state)).toEqual(["decompose", "few-shot"]);
  });

  it("opens empty when there is no selection", () => {
    const state = reduce(boot({ paste: "old draft", trail: [{ id: "t", bad: "a", good: "b", pasteBefore: "" }] }), {
      type: "summon",
      text: "",
      hadSelection: false,
      cards,
      revision: "rev-1",
    });
    expect(state.paste).toBe("");
    expect(state.hadSelection).toBe(false);
    expect(state.trail).toEqual([]);
    expect(terms(state)).toEqual([]);
  });
});

describe("keyboard loop", () => {
  it("tabs onto the first row and applies that swap", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "tab", shift: false });
    expect(state.cursor).toBe(0);
    expect(visibleMatches(state)[0]?.gloss).toMatch(/smaller problems/);
    state = reduce(state, { type: "apply" });
    expect(state.paste).toBe("Please decompose and give examples.");
    expect(state.trail).toHaveLength(1);
    expect(state.trail[0]?.bad).toBe("break it into steps");
    expect(state.trail[0]?.good).toBe("decompose");
    expect(state.morph?.end).toBe(state.morph ? state.paste.indexOf("decompose") + "decompose".length : -1);
    expect(terms(state)).toEqual(["few-shot"]);
  });

  it("applies the first match from the paste field without a click", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    expect(state.cursor).toBe(-1);
    state = reduce(state, { type: "apply" });
    expect(state.paste).toContain("decompose");
    expect(state.paste).not.toContain("break it into steps");
  });

  it("shift-tab from the first row returns to the paste", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "tab", shift: false });
    state = reduce(state, { type: "tab", shift: true });
    expect(state.cursor).toBe(-1);
  });

  it("filters the current matches and shakes once when the filter misses", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "tab", shift: false });
    state = reduce(state, { type: "filter-append", key: "f" });
    state = reduce(state, { type: "filter-append", key: "e" });
    state = reduce(state, { type: "filter-append", key: "w" });
    expect(terms(state)).toEqual(["few-shot"]);
    expect(state.shake).toBe(0);
    state = reduce(state, { type: "filter-append", key: "z" });
    expect(terms(state)).toEqual([]);
    expect(state.shake).toBe(1);
    state = reduce(state, { type: "filter-append", key: "z" });
    expect(state.shake).toBe(1);
    expect(terms(state)).toEqual([]);
  });

  it("keeps the draft on abort and restores an apply with the trail", () => {
    let state = reduce(boot(), { type: "type", text: demo, resnapshot: false });
    state = reduce(state, { type: "apply" });
    const sharpened = state.paste;
    state = reduce(state, { type: "abort" });
    expect(state.paste).toBe(sharpened);
    expect(state.phase).toBe("abort");
    state = reduce(state, { type: "settled" });
    expect(state.phase).toBe("live");
    expect(state.paste).toBe(sharpened);
    state = reduce(state, { type: "undo" });
    expect(state.paste).toBe(demo);
    expect(state.trail).toEqual([]);
  });
});

describe("pack snapshot", () => {
  const nextCards: Card[] = [
    {
      term: "role",
      patterns: ["hello"],
      bad: "hello",
      good: "role",
      visual: "ink",
      gloss: "Set who is speaking.",
    },
  ];

  it("does not swap cards while typing", () => {
    let state = reduce(boot(), { type: "type", text: "give examples", resnapshot: false });
    state = reduce(state, { type: "cache", cards: nextCards, revision: "rev-2" });
    state = reduce(state, { type: "type", text: "give examples hello", resnapshot: false });
    expect(terms(state)).toEqual(["few-shot"]);
    expect(state.snapshotRevision).toBe("rev-1");
    expect(state.latestRevision).toBe("rev-2");
  });

  it("retakes the snapshot on a paste boundary and on an idle refresh", () => {
    let state = reduce(boot(), { type: "type", text: "give examples", resnapshot: false });
    state = reduce(state, { type: "cache", cards: nextCards, revision: "rev-2" });
    state = reduce(state, { type: "refresh" });
    expect(state.snapshotRevision).toBe("rev-1");
    state = reduce(state, { type: "type", text: "hello", resnapshot: true });
    expect(terms(state)).toEqual(["role"]);
    expect(state.snapshotRevision).toBe("rev-2");
  });

  it("refreshes immediately when the field is between pastes", () => {
    let state = reduce(boot(), { type: "cache", cards: nextCards, revision: "rev-2" });
    state = reduce(state, { type: "refresh" });
    expect(state.snapshotRevision).toBe("rev-2");
    state = reduce(state, { type: "type", text: "hello", resnapshot: false });
    expect(terms(state)).toEqual(["role"]);
  });
});
