import { describe, expect, it } from 'vitest';
import { evaluate, parseEquation } from '../src/model/expr';
import { applyKey } from '../src/ui/keypadEdit';
import { CONTROL_KEYS, DIGIT_KEYS, FUNCTION_KEYS, symbolKeys, type KeyDef } from '../src/ui/keypadLayout';

/** Text a sequence of insert keys would produce. */
const type = (keys: KeyDef[]) =>
  keys.reduce((text, k) => (k.action ? applyKey(text, text.length, text.length, k.action).text : text), '');
const byLabel = (label: string) => {
  const k = [...FUNCTION_KEYS, ...symbolKeys('A'), ...DIGIT_KEYS].find((x) => x.label === label);
  if (!k) throw new Error(`no key ${label}`);
  return k;
};

describe('keypad layout', () => {
  it('every function key inserts a name the expression parser understands', () => {
    for (const k of FUNCTION_KEYS.filter((x) => x.kind === 'func')) {
      const r = evaluate(`${type([k])}1)`);
      expect(r.ok, k.label).toBe(true);
    }
  });

  it('constants, powers, root and degree keys produce valid expressions', () => {
    expect(evaluate(type(['2', 'aᵇ', '3'].map(byLabel)))).toEqual({ ok: true, value: 8 });
    expect(evaluate(type(['3', 'a²'].map(byLabel)))).toEqual({ ok: true, value: 9 });
    expect(evaluate(type(['√', '4'].map(byLabel)))).toEqual({ ok: true, value: 2 });
    expect(evaluate(type(['sin', '3', '0', '°', ')'].map(byLabel)))).toMatchObject({ ok: true });
    expect(evaluate(type(['2', 'π'].map(byLabel)))).toMatchObject({ ok: true });
    expect(evaluate(type(['e'].map(byLabel)))).toMatchObject({ ok: true });
  });

  it('operator keys type an equation the graph parser accepts', () => {
    // y = 2x + 1 − 6 ÷ 3 × x
    const keys = ['y', '=', '2', 'x', '+', '1', '−', '6', '÷', '3', '×', 'x'].map(byLabel);
    expect(parseEquation(type(keys)).ok).toBe(true);
  });

  it('every key has a unique aria label (it is also the React key)', () => {
    const all = [...FUNCTION_KEYS, ...symbolKeys('B'), ...DIGIT_KEYS, ...CONTROL_KEYS];
    expect(new Set(all.map((k) => k.aria)).size).toBe(all.length);
  });

  it('blocks fill their grids exactly (4×4, 4×4, 3×4, 2×4)', () => {
    const cells = (keys: KeyDef[]) => keys.reduce((n, k) => n + (k.span ?? 1) * (k.tall ? 2 : 1), 0);
    expect(cells(FUNCTION_KEYS)).toBe(16);
    expect(cells(symbolKeys('A'))).toBe(16);
    expect(cells(DIGIT_KEYS)).toBe(12);
    expect(cells(CONTROL_KEYS)).toBe(8);
  });
});
