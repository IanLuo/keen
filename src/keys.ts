export type KeyIn = {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
};

export type KeyContext = {
  cursor: number;
  canUndoApply: boolean;
};

export type KeyIntent =
  | { type: "ignore" }
  | { type: "newline" }
  | { type: "tab"; shift: boolean }
  | { type: "apply" }
  | { type: "commit" }
  | { type: "abort" }
  | { type: "undo" }
  | { type: "hints" }
  | { type: "refresh" }
  | { type: "filter-append"; key: string }
  | { type: "filter-backspace" };

export function intentFor(event: KeyIn, ctx: KeyContext): KeyIntent {
  if (event.isComposing) return { type: "ignore" };
  const meta = Boolean(event.metaKey || event.ctrlKey);
  if (event.repeat && (event.key === "Enter" || event.key === "Escape" || event.key === "Tab")) {
    return { type: "ignore" };
  }
  if (event.key === "Escape") return { type: "abort" };
  if (event.key === "Enter" && meta) return { type: "commit" };
  if (event.key === "Enter" && event.shiftKey) return { type: "newline" };
  if (event.key === "Enter") return { type: "apply" };
  if (event.key === "Tab" && !meta && !event.altKey) {
    return { type: "tab", shift: Boolean(event.shiftKey) };
  }
  if (meta) {
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey && ctx.canUndoApply) return { type: "undo" };
    if (key === "r" && !event.shiftKey) return { type: "refresh" };
    return { type: "ignore" };
  }
  if (event.altKey) return { type: "ignore" };
  if (ctx.cursor >= 0) {
    if (event.key === "ArrowDown") return { type: "tab", shift: false };
    if (event.key === "ArrowUp") return { type: "tab", shift: true };
    if (event.key === "Backspace") return { type: "filter-backspace" };
    if (event.key === "?") return { type: "hints" };
    if (event.key.length === 1 && event.key !== "Dead" && event.key !== "Unidentified") {
      return { type: "filter-append", key: event.key };
    }
  }
  return { type: "ignore" };
}
