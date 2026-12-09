import { useRef, type ReactNode, type RefObject } from "react";
import { focusedUnderline } from "./decisions";
import type { Match, Morph } from "./types";

type Props = {
  paste: string;
  focused: Match | null;
  morph: Morph | null;
  areaRef: RefObject<HTMLTextAreaElement | null>;
  onChange: (text: string, resnapshot: boolean) => void;
  onFocusPaste: () => void;
};

export function PasteField({ paste, focused, morph, areaRef, onChange, onFocusPaste }: Props) {
  const resnapshot = useRef(false);

  return (
    <div className="paste">
      <div className="frame">
        <div className="layer" aria-hidden="true">
          {segments(paste, focused, morph)}
          {"\n"}
        </div>
        <textarea
          ref={areaRef}
          value={paste}
          data-testid="paste"
          aria-label="Fuzzy text"
          placeholder="Paste something fuzzy…"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          onFocus={onFocusPaste}
          onPaste={() => {
            resnapshot.current = true;
          }}
          onChange={(event) => {
            const boundary = resnapshot.current;
            resnapshot.current = false;
            onChange(event.target.value, boundary);
          }}
        />
      </div>
    </div>
  );
}

function segments(paste: string, focused: Match | null, morph: Morph | null): ReactNode[] {
  const ranges: { start: number; end: number; kind: "snap" | "on"; token: number }[] = [];
  if (morph && morph.start >= 0 && morph.end <= paste.length && morph.end > morph.start) {
    ranges.push({ start: morph.start, end: morph.end, kind: "snap", token: morph.token });
  }
  const underline = focusedUnderline(focused);
  if (underline) {
    const overlaps = ranges.some((range) => underline.start < range.end && underline.end > range.start);
    if (!overlaps) {
      ranges.push({ start: underline.start, end: underline.end, kind: "on", token: 0 });
    }
  }
  ranges.sort((a, b) => a.start - b.start);

  const out: ReactNode[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start < cursor) continue;
    if (range.start > cursor) out.push(paste.slice(cursor, range.start));
    const text = paste.slice(range.start, range.end);
    const key = `${range.kind}-${range.start}-${range.token}`;
    if (range.kind === "snap") {
      out.push(
        <span key={key} className="snap" data-testid="snap">
          {text}
        </span>,
      );
    } else {
      out.push(
        <mark key={key} className={range.kind === "on" ? "on" : undefined}>
          {text}
        </mark>,
      );
    }
    cursor = range.end;
  }
  if (cursor < paste.length) out.push(paste.slice(cursor));
  return out;
}
