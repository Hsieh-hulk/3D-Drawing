import { create } from 'zustand';
import { readStorage, writeStorage } from '../store/persistence';

export const SECTION_KEYS = ['equations', 'solids', 'planes', 'points', 'vectors', 'segments'] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

const CLOSED_KEY = 'objects.closedSections';

/** The sections the student folded away; everything is open when nothing valid is stored. */
export function parseClosedSections(raw: string | null): SectionKey[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(list) ? SECTION_KEYS.filter((k) => list.includes(k)) : [];
  } catch {
    return [];
  }
}

interface SectionState {
  closed: SectionKey[];
  toggle: (key: SectionKey) => void;
  open: (key: SectionKey) => void;
}

export const useSectionStore = create<SectionState>()((set, get) => {
  const keep = (closed: SectionKey[]) => {
    writeStorage(CLOSED_KEY, JSON.stringify(closed));
    set({ closed });
  };
  return {
    closed: parseClosedSections(readStorage(CLOSED_KEY)),
    toggle: (key) => {
      const { closed } = get();
      keep(closed.includes(key) ? closed.filter((k) => k !== key) : [...closed, key]);
    },
    open: (key) => {
      const { closed } = get();
      if (closed.includes(key)) keep(closed.filter((k) => k !== key));
    },
  };
});
