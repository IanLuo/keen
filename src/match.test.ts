import { describe, expect, it } from "vitest";
import sample from "../packs/sample.json";
import { filterMatches, locate, matchPaste } from "./match";
import type { Card } from "./types";

const cards = sample.cards as Card[];
const demo = "Please break it into steps and give examples.";

describe("matchPaste", () => {
  it("finds the two demo spans and nothing else in the pack", () => {
    expect(cards).toHaveLength(5);
    const matches = matchPaste(demo, cards);
    expect(matches.map((match) => match.term)).toEqual(["decompose", "few-shot"]);
    expect(matches[0]?.span).toBe("break it into steps");
    expect(matches[1]?.span).toBe("give examples");
  });

  it("matches case-insensitively and keeps the pasted slice", () => {
    const matches = matchPaste("Please Give Examples.", cards);
    expect(matches.map((match) => match.term)).toEqual(["few-shot"]);
    expect(matches[0]?.span).toBe("Give Examples");
  });

  it("uses a pattern when the bad phrase is absent", () => {
    const matches = matchPaste("Could you break this down?", cards);
    expect(matches.map((match) => match.term)).toEqual(["decompose"]);
    expect(matches[0]?.span).toBe("break this down");
  });

  it("returns nothing for an empty paste or an unrelated paste", () => {
    expect(matchPaste("", cards)).toEqual([]);
    expect(matchPaste("hello there", cards)).toEqual([]);
  });

  it("does not treat an empty pattern as a match-everything trigger", () => {
    const card: Card = {
      term: "empty",
      patterns: ["", "   "],
      bad: "",
      good: "nope",
      visual: "ink",
    };
    expect(matchPaste("anything", [card])).toEqual([]);
    expect(locate("anything", "")).toBeNull();
  });
});

describe("filterMatches", () => {
  const matches = matchPaste(demo, cards);

  it("returns the full paste list when the filter is empty", () => {
    expect(filterMatches(matches, "").map((match) => match.term)).toEqual(["decompose", "few-shot"]);
    expect(filterMatches(matches, "   ")).toHaveLength(2);
  });

  it("narrows this paste only and stays quiet when nothing hits", () => {
    expect(filterMatches(matches, "few").map((match) => match.term)).toEqual(["few-shot"]);
    expect(filterMatches(matches, "zzzz")).toEqual([]);
    expect(filterMatches(matches, "role")).toEqual([]);
  });
});
