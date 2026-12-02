import { describe, expect, it } from 'vitest';
import { placePopover } from '../src/ui/popoverPos';

const win = { width: 1280, height: 800 };

describe('placePopover', () => {
  it('opens above a trigger near the bottom, right-aligned with it', () => {
    expect(placePopover({ top: 730, right: 1264 }, win)).toEqual({ bottom: 78, right: 16, maxHeight: 710 });
  });

  it('uses the whole window height when there is too little room above', () => {
    expect(placePopover({ top: 150, right: 1264 }, win)).toEqual({ bottom: 12, right: 16, maxHeight: 776 });
  });

  it('keeps a gap to the window edge', () => {
    expect(placePopover({ top: 730, right: 1278 }, win).right).toBe(12);
  });
});
