import { describe, expect, it } from 'vitest';
import { formatDecimal, formatDegrees, formatExact, formatVec, specialAngleFromCos, toFraction } from '../src/model/exactForm';

describe('formatExact', () => {
  it('writes integers, short decimals and fractions', () => {
    expect(formatExact(3)).toBe('3');
    expect(formatExact(-0)).toBe('0');
    expect(formatExact(0.1 + 0.2)).toBe('0.3'); // float noise does not leak out
    expect(formatExact(2.5)).toBe('2.5');
    expect(formatExact(1 / 3)).toBe('1/3');
    expect(formatExact(-2 / 7)).toBe('-2/7');
  });

  it('writes single radicals in simplest form', () => {
    expect(formatExact(Math.sqrt(5))).toBe('√5');
    expect(formatExact(2 * Math.sqrt(3))).toBe('2√3');
    expect(formatExact(Math.sqrt(12))).toBe('2√3');
    expect(formatExact((3 * Math.sqrt(2)) / 2)).toBe('3√2/2');
    expect(formatExact(-Math.sqrt(2) / 2)).toBe('-√2/2');
    expect(formatExact(2 / Math.sqrt(3))).toBe('2√3/3');
  });

  it('falls back to decimals for sums and transcendental values', () => {
    expect(formatExact(1 + Math.sqrt(2))).toBe('2.4142');
    expect(formatExact(Math.PI)).toBe('3.1416');
  });
});

describe('other formatters', () => {
  it('formats decimals and degrees', () => {
    expect(formatDecimal(0.5963, 4)).toBe('0.5963');
    expect(formatDecimal(2.5)).toBe('2.5');
    expect(formatDecimal(0.1 + 0.2)).toBe('0.3');
    expect(formatDecimal(-0.00001)).toBe('0');
    expect(formatDegrees(53.396)).toBe('53.4°');
    expect(formatDegrees(90)).toBe('90°');
  });

  it('recognises special angles from their cosine', () => {
    expect(specialAngleFromCos(Math.sqrt(2) / 2)).toBe(45);
    expect(specialAngleFromCos(-0.5)).toBe(120);
    expect(specialAngleFromCos(1)).toBe(0);
    expect(specialAngleFromCos(0)).toBe(90);
    expect(specialAngleFromCos(0.6)).toBeNull();
  });

  it('finds small fractions only', () => {
    expect(toFraction(0.333333333333)).toEqual([1, 3]);
    expect(toFraction(-1.5)).toEqual([-3, 2]);
    expect(toFraction(Math.SQRT2)).toBeNull();
  });

  it('formats vectors component by component', () => {
    expect(formatVec([1, -0.5, Math.sqrt(2)])).toBe('(1, -0.5, √2)');
  });
});
