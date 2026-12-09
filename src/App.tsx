import { useEffect, useRef, useState } from "react";
import { dismiss, inTauri, loadPack, onSummon } from "./api";
import { dismissRequest } from "./decisions";
import { intentFor } from "./keys";
import { MatchList } from "./MatchList";
import { PasteField } from "./PasteField";
import { initialState, reduce, visibleMatches, type Action, type State } from "./reduce";
import type { Card } from "./types";

const HINTS_KEY = "keen.hintsSeen";

export function App() {
  const [state, setState] = useState<State>(initialState);
  const [summonToken, setSummonToken] = useState(1);
  const [arrive, setArrive] = useState(true);
  const [hints, setHints] = useState(false);
  const live = useRef(state);
  live.current = state;
  const latestRef = useRef({ cards: [] as Card[], revision: "" });
  latestRef.current = { cards: state.latestCards, revision: state.latestRevision };
  const pasteRef = useRef<HTMLTextAreaElement>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const hintsToggle = useRef<() => void>(() => {});

  const dispatch = (action: Action) => {
    setState((current) => reduce(current, action));
  };

  hintsToggle.current = () => {
    setHints((on) => {
      if (on) {
        try {
          localStorage.setItem(HINTS_KEY, "1");
        } catch {
          /* ignore */
        }
      }
      return !on;
    });
  };

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const pack = await loadPack();
        if (!stop) dispatch({ type: "cache", cards: pack.cards, revision: pack.revision });
      } catch (error) {
        console.error(error);
      }
    };
    void tick();
    if (!inTauri()) return () => { stop = true; };
    const id = window.setInterval(() => void tick(), 2000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let unlisten = () => {};
    let cancelled = false;
    void onSummon((event) => {
      document.documentElement.dataset.dismissed = "";
      if (event.mode === "refocus") {
        dispatch({ type: "refocus" });
        setSummonToken((token) => token + 1);
        return;
      }
      const latest = latestRef.current;
      dispatch({
        type: "summon",
        text: event.mode === "inject" ? event.text : "",
        hadSelection: event.mode === "inject",
        cards: latest.cards,
        revision: latest.revision,
      });
      setSummonToken((token) => token + 1);
    }).then((stop) => {
      if (cancelled) stop();
      else unlisten = stop;
    });
    return () => {
      cancelled = true;
      unlisten();
    };
  }, []);

  useEffect(() => {
    try {
      if (!localStorage.getItem(HINTS_KEY)) setHints(true);
    } catch {
      setHints(true);
    }
  }, []);

  useEffect(() => {
    if (!hints) return;
    const timer = window.setTimeout(() => {
      setHints(false);
      try {
        localStorage.setItem(HINTS_KEY, "1");
      } catch {
        /* ignore */
      }
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [hints]);

  useEffect(() => {
    setArrive(true);
    const timer = window.setTimeout(() => setArrive(false), 160);
    return () => window.clearTimeout(timer);
  }, [summonToken]);

  useEffect(() => {
    const token = state.morph?.token;
    if (!token) return;
    const timer = window.setTimeout(() => dispatch({ type: "clear-morph" }), 420);
    return () => window.clearTimeout(timer);
  }, [state.morph?.token]);

  useEffect(() => {
    if (state.phase === "live") return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = state.phase === "commit" && !reduceMotion ? 170 : 20;
    const mode = state.phase;
    const timer = window.setTimeout(() => {
      const request = dismissRequest(live.current);
      if (!request || request.mode !== mode) return;
      void dismiss(request).finally(() => dispatch({ type: "settled" }));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [state.phase]);

  useEffect(() => {
    if (state.cursor < 0) {
      pasteRef.current?.focus();
      return;
    }
    rowRefs.current[state.cursor]?.focus();
  }, [state.cursor]);

  useEffect(() => {
    const field = pasteRef.current;
    if (!field) return;
    field.focus();
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }, [summonToken]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const current = live.current;
      const intent = intentFor(
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          isComposing: event.isComposing,
          repeat: event.repeat,
        },
        {
          cursor: current.cursor,
          canUndoApply: current.trail.length > 0 && current.paste === current.appliedPaste,
        },
      );
      if (intent.type === "ignore" || intent.type === "newline") return;
      event.preventDefault();
      event.stopPropagation();
      switch (intent.type) {
        case "tab":
          dispatch({ type: "tab", shift: intent.shift });
          break;
        case "apply":
          dispatch({ type: "apply" });
          break;
        case "commit":
          dispatch({ type: "commit" });
          break;
        case "abort":
          dispatch({ type: "abort" });
          break;
        case "undo":
          dispatch({ type: "undo" });
          break;
        case "hints":
          hintsToggle.current();
          break;
        case "refresh":
          dispatch({ type: "refresh" });
          break;
        case "filter-append":
          dispatch({ type: "filter-append", key: intent.key });
          break;
        case "filter-backspace":
          dispatch({ type: "filter-backspace" });
          break;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    window.__KEEN_TEST__ = {
      summon(text, hadSelection = false) {
        document.documentElement.dataset.dismissed = "";
        const latest = latestRef.current;
        dispatch({
          type: "summon",
          text,
          hadSelection,
          cards: latest.cards,
          revision: latest.revision,
        });
        setSummonToken((token) => token + 1);
      },
      setLatest(cards, revision) {
        dispatch({ type: "cache", cards, revision });
      },
      state: () => live.current,
    };
    return () => {
      delete window.__KEEN_TEST__;
    };
  }, []);

  const visible = visibleMatches(state);
  const focused = state.cursor >= 0 ? visible[state.cursor] ?? null : null;
  const stale = state.latestRevision !== "" && state.latestRevision !== state.snapshotRevision;
  const shellClass = [
    "shell",
    arrive && state.phase === "live" ? "arrive" : "",
    state.phase === "commit" ? "commit" : "",
    state.phase === "abort" ? "abort" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClass} data-testid="shell" data-phase={state.phase}>
      {stale ? (
        <button
          type="button"
          className="refresh"
          data-testid="refresh"
          tabIndex={-1}
          aria-label={
            state.paste.trim() || state.trail.length
              ? "Pack is stale. Applies on the next paste."
              : "Refresh pack"
          }
          onClick={() => dispatch({ type: "refresh" })}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M20 12a8 8 0 1 1-2.2-5.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M20 4.5V9h-4.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : null}
      {state.phase === "commit" ? (
        <div className="check" data-testid="check" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path
              d="M5 12.5 9.2 17 19 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      ) : null}
      <PasteField
        paste={state.paste}
        focused={focused}
        morph={state.morph}
        areaRef={pasteRef}
        onFocusPaste={() => dispatch({ type: "focus-paste" })}
        onChange={(text, resnapshot) => dispatch({ type: "type", text, resnapshot })}
      />
      <MatchList
        matches={visible}
        cursor={state.cursor}
        filter={state.filter}
        shake={state.shake}
        rowRefs={rowRefs}
        onFocusIndex={(index) => dispatch({ type: "focus-index", index })}
        onApplyIndex={(index) => dispatch({ type: "apply-index", index })}
      />
      {state.trail.length > 0 ? (
        <div className="trail" data-testid="trail">
          {state.trail.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              data-testid="chip"
              tabIndex={-1}
              aria-label={`Undo ${item.good}`}
              onClick={() => dispatch({ type: "undo", id: item.id })}
            >
              <s>{item.bad}</s> → {item.good}
            </button>
          ))}
        </div>
      ) : null}
      {hints ? (
        <p className="keys" data-testid="hints">
          Tab row · Enter apply · ⌘Enter copy · Esc close
        </p>
      ) : null}
    </div>
  );
}
