import { useEffect, useRef, type MutableRefObject } from "react";
import type { Match } from "./types";

const TICKS: Record<string, string> = {
  ink: "var(--ink)",
  amber: "var(--mark)",
  line: "#8d8478",
};

type Props = {
  matches: Match[];
  cursor: number;
  filter: string;
  shake: number;
  rowRefs: MutableRefObject<(HTMLDivElement | null)[]>;
  onFocusIndex: (index: number) => void;
  onApplyIndex: (index: number) => void;
};

export function MatchList({
  matches,
  cursor,
  filter,
  shake,
  rowRefs,
  onFocusIndex,
  onApplyIndex,
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list || shake === 0) return;
    list.classList.remove("shake");
    void list.offsetWidth;
    list.classList.add("shake");
  }, [shake]);

  return (
    <div className="matches">
      {filter ? (
        <div className="filter" data-testid="filter">
          {filter}
        </div>
      ) : null}
      <div
        ref={listRef}
        id="matches"
        className="list"
        role="listbox"
        aria-label={filter ? `Matches filtered by ${filter}` : "Matches"}
        data-testid="match-list"
        data-shake={shake}
      >
        {matches.map((match, index) => {
          const selected = index === cursor;
          return (
            <div
              key={match.id}
              ref={(node) => {
                rowRefs.current[index] = node;
              }}
              id={`match-${index}`}
              role="option"
              aria-selected={selected}
              tabIndex={-1}
              className={selected ? "row selected" : "row"}
              data-testid="match"
              data-term={match.term}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onFocusIndex(index)}
              onDoubleClick={() => onApplyIndex(index)}
            >
              <span className="tick" style={{ background: TICKS[match.visual] ?? "var(--ink)" }} />
              <span className="term">{match.term}</span>
              {selected ? (
                <>
                  <span className="swap">
                    <s>{match.span}</s>
                    <span aria-hidden="true"> → </span>
                    <span className="good">{match.good}</span>
                  </span>
                  {match.gloss ? (
                    <span className="gloss" data-testid="gloss">
                      {match.gloss}
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
