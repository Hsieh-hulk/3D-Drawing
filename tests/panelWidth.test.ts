import { describe, expect, it } from 'vitest';
import { clampPanelWidth, parseStoredWidth, PANEL_MAX_PX, PANEL_MIN_PX } from '../src/ui/panelWidth';

describe('clampPanelWidth', () => {
  it('keeps a width inside the limits', () => {
    expect(clampPanelWidth(100, 1600)).toBe(PANEL_MIN_PX);
    expect(clampPanelWidth(900, 1600)).toBe(PANEL_MAX_PX);
    expect(clampPanelWidth(400.4, 1600)).toBe(400);
  });

  it('leaves the drawing at least 360px beside the navigation rail on a narrow window', () => {
    expect(clampPanelWidth(560, 900)).toBe(900 - 360 - 80);
  });

  it('never goes below the minimum, even on a tiny window or with NaN', () => {
    expect(clampPanelWidth(500, 500)).toBe(PANEL_MIN_PX);
    expect(clampPanelWidth(NaN, 1600)).toBe(PANEL_MIN_PX);
  });
});

describe('parseStoredWidth', () => {
  it('reads numbers and rejects junk', () => {
    expect(parseStoredWidth('420')).toBe(420);
    expect(parseStoredWidth(null)).toBeNull();
    expect(parseStoredWidth('abc')).toBeNull();
    expect(parseStoredWidth('-5')).toBeNull();
  });
});
