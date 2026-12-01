/** A run of working text: plain, or a vector name that gets an arrow drawn above it (textbook style). */
export type MathPart = { text: string; vec: boolean };

/**
 * The model writes a vector as its name followed by "→" (`AB→`, `A'B'→`, `u→`, `n₁→`). Splits a line of
 * working into parts so the UI can draw that arrow above the name instead of printing it after.
 */
const VECTOR_NAME = /((?:[A-Z][0-9₀-₉']*)+|[a-z][0-9₀-₉']*)→/g;

export function splitVectorNames(text: string): MathPart[] {
  const parts: MathPart[] = [];
  let last = 0;
  for (const m of text.matchAll(VECTOR_NAME)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ text: text.slice(last, at), vec: false });
    parts.push({ text: m[1], vec: true });
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), vec: false });
  return parts;
}
