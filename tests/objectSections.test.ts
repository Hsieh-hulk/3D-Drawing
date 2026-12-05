import { beforeEach, describe, expect, it } from 'vitest';
import { parseClosedSections, useSectionStore } from '../src/ui/objectSections';
import { usePanelStore } from '../src/ui/panelTab';

describe('parseClosedSections', () => {
  it('reads the stored closed sections, in list order', () => {
    expect(parseClosedSections('["points","solids"]')).toEqual(['solids', 'points']);
  });

  it('opens everything when nothing valid is stored', () => {
    expect(parseClosedSections(null)).toEqual([]);
    expect(parseClosedSections('junk')).toEqual([]);
    expect(parseClosedSections('{"points":true}')).toEqual([]);
    expect(parseClosedSections('["points",3,"nope"]')).toEqual(['points']);
  });
});

describe('section store', () => {
  beforeEach(() => useSectionStore.setState({ closed: [] }));

  it('toggles one section without touching the others', () => {
    useSectionStore.getState().toggle('points');
    useSectionStore.getState().toggle('solids');
    useSectionStore.getState().toggle('points');
    expect(useSectionStore.getState().closed).toEqual(['solids']);
  });

  it('opening an open section changes nothing', () => {
    useSectionStore.getState().toggle('points');
    useSectionStore.getState().open('vectors');
    useSectionStore.getState().open('points');
    expect(useSectionStore.getState().closed).toEqual([]);
  });
});

describe('reveal counter', () => {
  it('advances on every pick, so tapping the selected object again reopens its section', () => {
    const before = usePanelStore.getState().revealCount;
    usePanelStore.getState().revealSelection('p1', { drawTool: null, placeMode: false });
    usePanelStore.getState().revealSelection('p1', { drawTool: null, placeMode: false });
    expect(usePanelStore.getState().revealCount).toBe(before + 2);
  });
});
