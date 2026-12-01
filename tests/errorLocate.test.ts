import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/model/commands';
import { locateError } from '../src/model/errorLocate';
import { EMPTY_SCENE } from '../src/model/scene';

/** The span of text `locateError` points at for what the real parser says about `input`. */
function spanFor(input: string): string | null {
  const r = runCommand(input, EMPTY_SCENE);
  if (r.ok) throw new Error(`${input} should fail`);
  const s = locateError(input, r.error);
  return s ? input.slice(s.start, s.end) : null;
}

describe('locateError', () => {
  it('points at a symbol the parser cannot read', () => {
    expect(spanFor('A(1, 2, 3 # 4)')).toBe('#');
  });

  it('points at an unknown name inside a coordinate', () => {
    expect(spanFor('A(1, foo, 3)')).toBe('foo');
  });

  it('points at square brackets', () => {
    expect(spanFor('A[1, 2, 3]')).toBe('[');
  });

  it('points at the unmatched parenthesis', () => {
    expect(spanFor('A(1, 2, 3')).toBe('(');
    expect(spanFor('A 1, 2, 3)')).toBe(')');
  });

  it('returns null for errors about the whole input', () => {
    expect(spanFor('A(1, 2)')).toBeNull();
  });
});
