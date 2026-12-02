import { AppIcon, InputIcon, ObjectsIcon, TemplatesIcon } from './icons';
import { PANEL_TABS, usePanelStore, type PanelTab } from './panelTab';

const ICONS: Record<PanelTab, () => React.JSX.Element> = {
  input: InputIcon,
  templates: TemplatesIcon,
  objects: ObjectsIcon,
};

/** Far-left rail (a bottom tab bar in the stacked layouts): one tab of the panel at a time. */
export function NavRail() {
  const tab = usePanelStore((s) => s.tab);
  const showTab = usePanelStore((s) => s.showTab);
  return (
    <nav className="rail" aria-label="面板分頁">
      <span className="rail-logo" aria-hidden="true">
        <AppIcon />
      </span>
      {PANEL_TABS.map((t) => {
        const Icon = ICONS[t.value];
        return (
          <button key={t.value} type="button" className="rail-btn" aria-pressed={tab === t.value} aria-controls="panel-body" onClick={() => showTab(t.value)}>
            <Icon />
            <span>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
