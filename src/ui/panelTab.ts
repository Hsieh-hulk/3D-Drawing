import { create } from 'zustand';
import { readStorage, writeStorage } from '../store/persistence';

export type PanelTab = 'input' | 'templates';

export const PANEL_TABS: { value: PanelTab; label: string }[] = [
  { value: 'input', label: '輸入' },
  { value: 'templates', label: '模板' },
];

const TAB_KEY = 'panel.tab';
const OPEN_KEY = 'panel.open';

/** The last chosen tab, or the input tab when nothing valid is stored. */
export function parseStoredTab(raw: string | null): PanelTab {
  return PANEL_TABS.find((t) => t.value === raw)?.value ?? 'input';
}

interface PanelState {
  tab: PanelTab;
  /** Side drawer shown (side-by-side layout). */
  open: boolean;
  /** Bottom sheet folded down to its handle (stacked layout). */
  collapsed: boolean;
  /** Counts picks on the drawing, so a folded list section reopens even when the same object is tapped again. */
  revealCount: number;
  /** The student chose a tab: show it, unfolding whatever hides it. */
  showTab: (tab: PanelTab) => void;
  /** An object was tapped on the drawing: bring its row forward, without moving the drawing under the finger. */
  revealSelection: (id: string | null, tool: { drawTool: string | null; placeMode: boolean }) => void;
  toggleOpen: () => void;
  setCollapsed: (collapsed: boolean) => void;
}

export const usePanelStore = create<PanelState>()((set, get) => {
  const keepTab = (tab: PanelTab) => writeStorage(TAB_KEY, tab);
  const keepOpen = (open: boolean) => writeStorage(OPEN_KEY, open ? '1' : '0');
  return {
    tab: parseStoredTab(readStorage(TAB_KEY)),
    open: readStorage(OPEN_KEY) !== '0',
    collapsed: false,
    revealCount: 0,
    showTab: (tab) => {
      keepTab(tab);
      keepOpen(true);
      set({ tab, open: true, collapsed: false });
    },
    revealSelection: (id, { drawTool, placeMode }) => {
      if (!id || drawTool || placeMode) return;
      keepTab('input');
      set({ tab: 'input', revealCount: get().revealCount + 1 });
    },
    toggleOpen: () => {
      const open = !get().open;
      keepOpen(open);
      set({ open });
    },
    setCollapsed: (collapsed) => set({ collapsed }),
  };
});
