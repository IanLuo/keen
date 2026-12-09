import type { Card, Match } from "./types";

/** Case-insensitive span. ASCII jargon doesn't change length when lowercased. */
export function locate(haystack: string, needle: string): { start: number; end: number } | null {
  if (!needle.trim()) return null;
  const foldedNeedle = needle.toLowerCase();
  if (foldedNeedle.length === needle.length && haystack.toLowerCase().length === haystack.length) {
    const index = haystack.toLowerCase().indexOf(foldedNeedle);
    if (index < 0) return null;
    return { start: index, end: index + foldedNeedle.length };
  }
  const width = needle.length;
  for (let start = 0; start + width <= haystack.length; start += 1) {
    if (haystack.slice(start, start + width).toLowerCase() === foldedNeedle) {
      return { start, end: start + width };
    }
  }
  return null;
}

/**
 * Matches for this paste only. Cards that don't hit the text are absent —
 * the pack is not a glossary to browse.
 */
export function matchPaste(text: string, cards: Card[]): Match[] {
  const found: Match[] = [];
  for (const card of cards) {
    let span = locate(text, card.bad);
    if (!span) {
      for (const pattern of card.patterns) {
        span = locate(text, pattern);
        if (span) break;
      }
    }
    if (!span) continue;
    const slice = text.slice(span.start, span.end);
    found.push({
      id: `${card.term}:${span.start}:${span.end}`,
      term: card.term,
      bad: card.bad,
      good: card.good,
      visual: card.visual,
      gloss: card.gloss,
      span: slice,
      start: span.start,
      end: span.end,
    });
  }
  found.sort((a, b) => a.start - b.start || a.term.localeCompare(b.term));
  return found;
}

/** Empty filter returns every match in this paste. It never widens to the pack. */
export function filterMatches(matches: Match[], filter: string): Match[] {
  const query = filter.trim().toLowerCase();
  if (!query) return matches;
  return matches.filter((match) => {
    const gloss = match.gloss?.toLowerCase() ?? "";
    return (
      match.term.toLowerCase().includes(query) ||
      match.span.toLowerCase().includes(query) ||
      match.bad.toLowerCase().includes(query) ||
      match.good.toLowerCase().includes(query) ||
      gloss.includes(query)
    );
  });
}
