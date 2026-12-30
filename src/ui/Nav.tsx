import type { ComponentType, ReactNode } from 'react';
import { haptic } from './haptics';
import { IconPlus } from '../components/icons';

export interface NavItem<T extends string = string> {
  id: T;
  label: string;
  icon: ComponentType<{ size?: number }>;
  /** Overdue count. Announced in the accessible name. */
  badge?: number;
}

function NavButton<T extends string>({ item, active, onSelect, variant }: { item: NavItem<T>; active: boolean; onSelect: () => void; variant: 'tab' | 'side' }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      className={variant === 'tab' ? 'ui-tab' : 'ui-side-item'}
      data-active={active || undefined}
      aria-current={active ? 'page' : undefined}
      aria-label={item.badge ? `${item.label}, ${item.badge} overdue` : undefined}
      onClick={(e) => {
        // From here on the active icon pops; not on the first paint.
        e.currentTarget.parentElement?.setAttribute('data-used', '');
        onSelect();
      }}
    >
      <Icon size={variant === 'tab' ? 22 : 20} />
      <span className="ui-nav-label">{item.label}</span>
      {!!item.badge && <span className="ui-nav-badge">{item.badge}</span>}
    </button>
  );
}

/**
 * Phones and tablets: a floating pill of tabs with a round add button beside it. Desktop: a sidebar on
 * the same navy as the header. Both come from one list; `sideOnly` items appear only in the sidebar.
 */
export function AppNav<T extends string>({
  items,
  value,
  onSelect,
  add,
  sidebarHeader,
}: {
  items: readonly (NavItem<T> & { sideOnly?: boolean })[];
  value: { tab: T; side: T };
  onSelect: (id: T) => void;
  add: { label: string; onPress: () => void; disabled?: boolean };
  sidebarHeader?: ReactNode;
}) {
  const tabs = items.filter((i) => !i.sideOnly);
  return (
    <>
      <div className="ui-dock-fade" aria-hidden="true" />
      <div className="ui-dock">
        <nav className="ui-tabbar" aria-label="Main">
          {/* One pill that travels to the active tab, like the one in a segmented control. */}
          <span className="ui-tab-pill" aria-hidden="true" style={{ ['--i' as string]: Math.max(0, tabs.findIndex((t) => t.id === value.tab)) }} />
          {tabs.map((item) => (
            <NavButton key={item.id} item={{ ...item, badge: undefined }} active={item.id === value.tab} onSelect={() => onSelect(item.id)} variant="tab" />
          ))}
        </nav>
        <button type="button" className="ui-fab" aria-label={add.label} disabled={add.disabled} onClick={() => {
            haptic('impactLight');
            add.onPress();
          }}
        >
          <IconPlus size={28} />
        </button>
      </div>
      <aside className="ui-sidebar">
        {sidebarHeader}
        <nav className="ui-side-nav" aria-label="Main">
          {items.map((item) => (
            <NavButton key={item.id} item={item} active={item.id === value.side} onSelect={() => onSelect(item.id)} variant="side" />
          ))}
        </nav>
        <button type="button" className="ui-side-add" aria-keyshortcuts="n" disabled={add.disabled} onClick={add.onPress}>
          <IconPlus size={20} />
          {add.label}
          <kbd aria-hidden="true">N</kbd>
        </button>
      </aside>
    </>
  );
}
