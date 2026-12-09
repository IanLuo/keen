import type { DismissRequest } from "./types";

/** One underline: the focused span. Unfocused matches stay plain. */
export function focusedUnderline(
  focused: { start: number; end: number } | null,
): { start: number; end: number } | null {
  if (!focused || focused.end <= focused.start) return null;
  return { start: focused.start, end: focused.end };
}

/** ⌘Enter copies. Esc does not. A captured selection is the only replace-on-commit. */
export function dismissRequest(state: {
  phase: "live" | "commit" | "abort";
  paste: string;
  hadSelection: boolean;
}): DismissRequest | null {
  if (state.phase === "live") return null;
  return {
    mode: state.phase,
    text: state.paste,
    replaceSelection: state.phase === "commit" && state.hadSelection,
  };
}
