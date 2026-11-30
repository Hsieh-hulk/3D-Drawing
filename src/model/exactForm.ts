import type { Vec3 } from './types';

/**
 * Turns computed numbers into the forms a textbook would print: integers, short decimals, small fractions
 * and single radicals (√5, 3√2/2). Anything else, e.g. 1 + √2, falls back to a decimal.
 */

const TOL = 1e-9;
const MAX_DEN = 100;

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** p/q with 0 < q ≤ 100 in lowest terms, |x − p/q| < 1e-9; null when there is none. */
export function toFraction(x: number): [p: number, q: number] | null {
  if (!Number.isFinite(x)) return null;
  for (let q = 1; q <= MAX_DEN; q++) {
    const p = Math.round(x * q);
    if (Math.abs(x - p / q) < TOL) {
      const g = gcd(p, q) || 1;
      return [p / g + 0, q / g];
    }
  }
  return null;
}

/** Up to `digits` decimals, trailing zeros dropped, never "-0". */
export function formatDecimal(x: number, digits = 4): string {
  const r = Number(x.toFixed(digits));
  return Object.is(r, -0) || r === 0 ? '0' : String(r);
}

/** Degrees with at most 2 decimals. */
export function formatDegrees(deg: number): string {
  return `${formatDecimal(deg, 2)}°`;
}

/** Splits n into k²·m with m square-free. */
function splitSquare(n: number): [k: number, m: number] {
  let k = 1;
  let m = n;
  for (let f = 2; f * f <= m; f++) {
    while (m % (f * f) === 0) {
      m /= f * f;
      k *= f;
    }
  }
  return [k, m];
}

/** True when x needs at most 4 decimals (0.3, 2.5, 0.25): typed values stay as typed. */
const isShortDecimal = (x: number) => Math.abs(x * 1e4 - Math.round(x * 1e4)) < 1e-5;

export function formatExact(x: number): string {
  if (!Number.isFinite(x)) return String(x);
  if (Math.abs(x) < TOL) return '0';
  if (Math.abs(x - Math.round(x)) < TOL) return String(Math.round(x));
  if (isShortDecimal(x)) return formatDecimal(x);
  const f = toFraction(x);
  if (f) return `${f[0]}/${f[1]}`;
  // Single radical: x² = p/q, so |x| = √(p·q)/q = k√m/q.
  const sq = toFraction(x * x);
  if (sq && sq[0] > 0 && sq[0] * sq[1] < 1e7) {
    const [k, m] = splitSquare(sq[0] * sq[1]);
    if (m > 1) {
      const g = gcd(k, sq[1]);
      const num = k / g;
      const den = sq[1] / g;
      const sign = x < 0 ? '-' : '';
      return `${sign}${num === 1 ? '' : num}√${m}${den === 1 ? '' : `/${den}`}`;
    }
  }
  return formatDecimal(x);
}

const SPECIAL_COS: [number, number][] = [
  [1, 0],
  [Math.sqrt(3) / 2, 30],
  [Math.SQRT1_2, 45],
  [0.5, 60],
  [0, 90],
  [-0.5, 120],
  [-Math.SQRT1_2, 135],
  [-Math.sqrt(3) / 2, 150],
  [-1, 180],
];

/** 0, 30, 45, 60, 90, 120, 135, 150 or 180 when cos θ is one of their exact cosines; otherwise null. */
export function specialAngleFromCos(c: number): number | null {
  const hit = SPECIAL_COS.find(([v]) => Math.abs(v - c) < TOL);
  return hit ? hit[1] : null;
}

export function formatVec(v: Vec3): string {
  return `(${v.map(formatExact).join(', ')})`;
}
