export type Card = {
  term: string;
  patterns: string[];
  bad: string;
  good: string;
  visual: string;
  gloss?: string;
};

export type Match = {
  id: string;
  term: string;
  bad: string;
  good: string;
  visual: string;
  gloss?: string;
  /** Exact slice of the paste that will be replaced. */
  span: string;
  start: number;
  end: number;
};

export type TrailItem = {
  id: string;
  bad: string;
  good: string;
  pasteBefore: string;
};

export type Morph = {
  start: number;
  end: number;
  token: number;
};

export type PackStatus = {
  revision: string;
  cards: Card[];
  source?: string;
};

export type SummonMode = "inject" | "empty" | "refocus";

export type SummonEvent = {
  mode: SummonMode;
  text: string;
};

export type DismissRequest = {
  mode: "commit" | "abort";
  text: string;
  replaceSelection: boolean;
};
