import { filterMatches, matchPaste } from "./match";
import type { Card, Match, Morph, TrailItem } from "./types";

export type State = {
  paste: string;
  cards: Card[];
  snapshotRevision: string;
  latestCards: Card[];
  latestRevision: string;
  filter: string;
  /** -1 keeps the caret in the paste. 0+ is a row in the visible list. */
  cursor: number;
  trail: TrailItem[];
  morph: Morph | null;
  shake: number;
  hadSelection: boolean;
  phase: "live" | "commit" | "abort";
  /** Paste text immediately after the last apply, so ⌘Z can tell typing apart. */
  appliedPaste: string | null;
};

export const initialState: State = {
  paste: "",
  cards: [],
  snapshotRevision: "",
  latestCards: [],
  latestRevision: "",
  filter: "",
  cursor: -1,
  trail: [],
  morph: null,
  shake: 0,
  hadSelection: false,
  phase: "live",
  appliedPaste: null,
};

export type Action =
  | { type: "cache"; cards: Card[]; revision: string }
  | { type: "summon"; text: string; hadSelection: boolean; cards: Card[]; revision: string }
  | { type: "refocus" }
  | { type: "type"; text: string; resnapshot: boolean }
  | { type: "tab"; shift: boolean }
  | { type: "focus-paste" }
  | { type: "focus-index"; index: number }
  | { type: "apply" }
  | { type: "apply-index"; index: number }
  | { type: "filter-append"; key: string }
  | { type: "filter-backspace" }
  | { type: "undo"; id?: string }
  | { type: "refresh" }
  | { type: "commit" }
  | { type: "abort" }
  | { type: "settled" }
  | { type: "clear-morph" };

let trailSeq = 1;

export function visibleMatches(state: State): Match[] {
  return filterMatches(matchPaste(state.paste, state.cards), state.filter);
}

export function reduce(state: State, action: Action): State {
  switch (action.type) {
    case "cache": {
      if (action.cards.length === 0) return state;
      const first = state.cards.length === 0;
      return {
        ...state,
        latestCards: action.cards,
        latestRevision: action.revision,
        cards: first ? action.cards : state.cards,
        snapshotRevision: first ? action.revision : state.snapshotRevision,
      };
    }
    case "summon": {
      const cards = action.cards.length > 0 ? action.cards : state.cards;
      const revision = action.cards.length > 0 ? action.revision : state.snapshotRevision;
      return {
        ...state,
        paste: action.text,
        hadSelection: action.hadSelection,
        cards,
        latestCards: action.cards.length > 0 ? action.cards : state.latestCards,
        snapshotRevision: revision,
        latestRevision: action.cards.length > 0 ? action.revision : state.latestRevision,
        filter: "",
        cursor: -1,
        trail: [],
        morph: null,
        phase: "live",
        appliedPaste: null,
      };
    }
    case "refocus":
      return state.phase === "live" ? state : { ...state, phase: "live" };
    case "type": {
      const prev = visibleMatches(state).length;
      const resnap = action.resnapshot && state.latestCards.length > 0;
      const next: State = {
        ...state,
        paste: action.text,
        filter: "",
        morph: null,
        cursor: -1,
        cards: resnap ? state.latestCards : state.cards,
        snapshotRevision: resnap ? state.latestRevision : state.snapshotRevision,
        appliedPaste: state.appliedPaste === action.text ? state.appliedPaste : null,
      };
      return withShake(next, prev);
    }
    case "tab":
      return moveCursor(state, action.shift);
    case "focus-paste":
      if (state.cursor < 0 && state.filter === "") return state;
      return { ...state, cursor: -1, filter: "" };
    case "focus-index":
      return { ...state, cursor: action.index };
    case "apply":
      return applyAt(state, state.cursor < 0 ? 0 : state.cursor);
    case "apply-index":
      return applyAt(state, action.index);
    case "filter-append": {
      if (state.cursor < 0 || action.key.length !== 1) return state;
      const prev = visibleMatches(state).length;
      const next: State = { ...state, filter: state.filter + action.key, morph: null };
      return placeCursor(withShake(next, prev), state.cursor);
    }
    case "filter-backspace": {
      if (state.cursor < 0 || state.filter.length === 0) return state;
      const prev = visibleMatches(state).length;
      const next: State = { ...state, filter: state.filter.slice(0, -1) };
      return placeCursor(withShake(next, prev), state.cursor);
    }
    case "undo": {
      if (state.trail.length === 0) return state;
      const idx = action.id
        ? state.trail.findIndex((item) => item.id === action.id)
        : state.trail.length - 1;
      if (idx < 0) return state;
      const item = state.trail[idx];
      if (!item) return state;
      const prev = visibleMatches(state).length;
      const next: State = {
        ...state,
        paste: item.pasteBefore,
        trail: state.trail.slice(0, idx),
        morph: null,
        appliedPaste: item.pasteBefore,
        cursor: -1,
        filter: "",
      };
      return withShake(next, prev);
    }
    case "refresh": {
      if (state.latestCards.length === 0) return state;
      const betweenPastes = state.paste.trim() === "" && state.trail.length === 0;
      if (!betweenPastes) return state;
      if (state.snapshotRevision === state.latestRevision && state.cards === state.latestCards) {
        return state;
      }
      return {
        ...state,
        cards: state.latestCards,
        snapshotRevision: state.latestRevision,
      };
    }
    case "commit":
      return state.phase === "commit" ? state : { ...state, phase: "commit" };
    case "abort":
      return state.phase === "abort" ? state : { ...state, phase: "abort" };
    case "settled":
      return state.phase === "live" ? state : { ...state, phase: "live" };
    case "clear-morph":
      return state.morph ? { ...state, morph: null } : state;
    default:
      return state;
  }
}

function moveCursor(state: State, shift: boolean): State {
  const visible = visibleMatches(state);
  if (visible.length === 0) return state;
  if (shift) {
    if (state.cursor <= 0) return { ...state, cursor: -1, filter: "" };
    return { ...state, cursor: state.cursor - 1 };
  }
  if (state.cursor < 0) return { ...state, cursor: 0 };
  return { ...state, cursor: (state.cursor + 1) % visible.length };
}

function placeCursor(state: State, previous: number): State {
  const count = visibleMatches(state).length;
  if (count === 0) return { ...state, cursor: state.filter ? 0 : -1 };
  return { ...state, cursor: Math.min(Math.max(previous, 0), count - 1) };
}

function applyAt(state: State, index: number): State {
  const visible = visibleMatches(state);
  const match = visible[index < 0 ? 0 : index];
  if (!match) return state;
  const paste = state.paste.slice(0, match.start) + match.good + state.paste.slice(match.end);
  const trail: TrailItem[] = [
    ...state.trail,
    {
      id: `t${trailSeq++}`,
      bad: match.span,
      good: match.good,
      pasteBefore: state.paste,
    },
  ];
  const next: State = {
    ...state,
    paste,
    trail,
    morph: {
      start: match.start,
      end: match.start + match.good.length,
      token: (state.morph?.token ?? 0) + 1,
    },
    appliedPaste: paste,
  };
  const count = visibleMatches(next).length;
  const cursor = count === 0 ? -1 : Math.min(index < 0 ? 0 : index, count - 1);
  return { ...next, cursor };
}

function withShake(state: State, previousCount: number): State {
  const nextCount = visibleMatches(state).length;
  const active = state.paste.trim().length > 0 || state.filter.trim().length > 0;
  if (active && previousCount > 0 && nextCount === 0) {
    return { ...state, shake: state.shake + 1 };
  }
  return state;
}
