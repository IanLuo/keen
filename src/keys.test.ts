import { describe, expect, it } from "vitest";
import { intentFor, type KeyContext } from "./keys";

const field: KeyContext = { cursor: -1, canUndoApply: false };
const row: KeyContext = { cursor: 0, canUndoApply: false };

describe("intentFor", () => {
  it("maps the summon loop without stealing paste chords", () => {
    expect(intentFor({ key: "Enter" }, field)).toEqual({ type: "apply" });
    expect(intentFor({ key: "Enter", metaKey: true }, field)).toEqual({ type: "commit" });
    expect(intentFor({ key: "Enter", ctrlKey: true }, field)).toEqual({ type: "commit" });
    expect(intentFor({ key: "Enter", shiftKey: true }, field)).toEqual({ type: "newline" });
    expect(intentFor({ key: "Escape" }, field)).toEqual({ type: "abort" });
    expect(intentFor({ key: "Tab" }, field)).toEqual({ type: "tab", shift: false });
    expect(intentFor({ key: "Tab", shiftKey: true }, field)).toEqual({ type: "tab", shift: true });
    expect(intentFor({ key: "v", metaKey: true }, field)).toEqual({ type: "ignore" });
    expect(intentFor({ key: "a", metaKey: true }, field)).toEqual({ type: "ignore" });
    expect(intentFor({ key: "f" }, field)).toEqual({ type: "ignore" });
  });

  it("filters from a focused row and keeps arrows inside the list", () => {
    expect(intentFor({ key: "f" }, row)).toEqual({ type: "filter-append", key: "f" });
    expect(intentFor({ key: "Backspace" }, row)).toEqual({ type: "filter-backspace" });
    expect(intentFor({ key: "?" }, row)).toEqual({ type: "hints" });
    expect(intentFor({ key: "ArrowDown" }, row)).toEqual({ type: "tab", shift: false });
    expect(intentFor({ key: "ArrowUp" }, row)).toEqual({ type: "tab", shift: true });
    expect(intentFor({ key: "ArrowDown" }, field)).toEqual({ type: "ignore" });
  });

  it("undoes an apply with ⌘Z only when the paste is still that apply", () => {
    expect(intentFor({ key: "z", metaKey: true }, { cursor: -1, canUndoApply: true })).toEqual({ type: "undo" });
    expect(intentFor({ key: "z", metaKey: true }, field)).toEqual({ type: "ignore" });
    expect(intentFor({ key: "r", metaKey: true }, field)).toEqual({ type: "refresh" });
    expect(intentFor({ key: "Enter", repeat: true }, field)).toEqual({ type: "ignore" });
  });
});
