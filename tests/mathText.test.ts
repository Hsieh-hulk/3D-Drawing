import { describe, expect, it } from 'vitest';
import { splitVectorNames } from '../src/ui/mathText';

describe('splitVectorNames', () => {
  it('turns a trailing arrow into a vector part', () => {
    expect(splitVectorNames('AB→ = (1, 2, 3)')).toEqual([
      { text: 'AB', vec: true },
      { text: ' = (1, 2, 3)', vec: false },
    ]);
  });

  it('handles primes, subscripts, lower-case names and several vectors in a row', () => {
    expect(splitVectorNames("|A'B'→ × u→| / n₁→").filter((p) => p.vec).map((p) => p.text)).toEqual(["A'B'", 'u', 'n₁']);
  });

  it('leaves text without arrows alone', () => {
    expect(splitVectorNames('d = |PQ| / 2')).toEqual([{ text: 'd = |PQ| / 2', vec: false }]);
  });
});
