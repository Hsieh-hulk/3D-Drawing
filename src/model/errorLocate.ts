import { normalizeInput } from './expr';

export interface ErrorSpan {
  /** Index of the first offending character in the text the student typed. */
  start: number;
  /** Index just after the last offending character. */
  end: number;
}

const QUOTED = /(?:無法辨識的符號|無法辨識的數字|不認得)「([^」]+)」/;

/** The first unmatched bracket of the typed text, or null when brackets pair up. */
function unmatchedParen(text: string): number | null {
  const stack: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') stack.push(i);
    else if (text[i] === ')') {
      if (stack.length === 0) return i; // a ")" with nothing to close
      stack.pop();
    }
  }
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

/**
 * Where in `input` the problem described by `error` is, when that can be told for sure: a symbol, number or
 * name the parser could not read, a square/curly bracket, or an unpaired parenthesis. Other errors (wrong
 * count of coordinates, a missing point, a duplicate) concern the whole input, so they return null.
 */
export function locateError(input: string, error: string): ErrorSpan | null {
  const quoted = QUOTED.exec(error);
  if (quoted) {
    const fragment = quoted[1];
    // Normalisation (full-width digits, "**" → "^") can change the length; then only an exact match counts.
    const hay = normalizeInput(input);
    const at = hay.length === input.length ? hay.indexOf(fragment) : input.indexOf(fragment);
    if (at >= 0) return { start: at, end: at + fragment.length };
    return null;
  }
  if (error.startsWith('座標請用小括號')) {
    const at = input.search(/[[\]{}]/);
    return at >= 0 ? { start: at, end: at + 1 } : null;
  }
  if (error.startsWith('括號沒有成對')) {
    const at = unmatchedParen(input);
    return at === null ? null : { start: at, end: at + 1 };
  }
  return null;
}
