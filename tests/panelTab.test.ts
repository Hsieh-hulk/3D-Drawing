import { beforeEach, describe, expect, it } from 'vitest';
import { parseStoredTab, usePanelStore } from '../src/ui/panelTab';

describe('parseStoredTab', () => {
  it('reads a known tab', () => {
    expect(parseStoredTab('templates')).toBe('templates');
    expect(parseStoredTab('objects')).toBe('input'); // value saved by an older version
  });

  it('falls back to the input tab when nothing valid is stored', () => {
    expect(parseStoredTab(null)).toBe('input');
    expect(parseStoredTab('junk')).toBe('input');
  });
});

describe('panel store', () => {
  beforeEach(() => usePanelStore.setState({ tab: 'input', open: true, collapsed: false }));

  it('choosing a tab opens a closed drawer and a collapsed sheet', () => {
    usePanelStore.setState({ open: false, collapsed: true });
    usePanelStore.getState().showTab('templates');
    expect(usePanelStore.getState()).toMatchObject({ tab: 'templates', open: true, collapsed: false });
  });

  it('picking an object on the drawing shows the input tab without unfolding the panel', () => {
    usePanelStore.setState({ tab: 'templates', open: false, collapsed: true });
    usePanelStore.getState().revealSelection('p1', { drawTool: null, placeMode: false });
    expect(usePanelStore.getState()).toMatchObject({ tab: 'input', open: false, collapsed: true });
  });

  it('keeps the tab when the selection is cleared', () => {
    usePanelStore.setState({ tab: 'templates' });
    usePanelStore.getState().revealSelection(null, { drawTool: null, placeMode: false });
    expect(usePanelStore.getState().tab).toBe('templates');
  });

  it('keeps the tab while a drawing tool or place mode is on', () => {
    usePanelStore.setState({ tab: 'templates' });
    usePanelStore.getState().revealSelection('p1', { drawTool: 'line', placeMode: false });
    usePanelStore.getState().revealSelection('p1', { drawTool: null, placeMode: true });
    expect(usePanelStore.getState().tab).toBe('templates');
  });

  it('toggles the side drawer and the bottom sheet', () => {
    usePanelStore.getState().toggleOpen();
    expect(usePanelStore.getState().open).toBe(false);
    usePanelStore.getState().setCollapsed(true);
    expect(usePanelStore.getState().collapsed).toBe(true);
  });
});
