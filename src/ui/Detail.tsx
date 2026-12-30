import type { ReactNode } from 'react';

export interface DetailItem {
  label: string;
  value: ReactNode;
}

export interface DetailProps {
  /** Ring or round icon beside the title. */
  media?: ReactNode;
  title: string;
  subtitle?: string;
  note?: string | null;
  items?: DetailItem[];
  /** Buttons, two to a row; a primary one takes the full width. */
  actions?: ReactNode;
}

/** Icon, title and one line of context. The heading of a detail sheet or panel. */
export function DetailHead({ media, title, subtitle, titleId }: Pick<DetailProps, 'media' | 'title' | 'subtitle'> & { titleId?: string }) {
  return (
    <div className="ui-detail-head">
      {media}
      <div>
        <h2 className="ui-detail-title" id={titleId}>
          {title}
        </h2>
        {subtitle && <p className="ui-detail-sub">{subtitle}</p>}
      </div>
    </div>
  );
}

/** The facts and actions of one entry. The same content fills the phone sheet and the side panel. */
export function DetailBody({ note, items = [], actions }: Pick<DetailProps, 'note' | 'items' | 'actions'>) {
  return (
    <>
      {note && <p className="ui-note">{note}</p>}
      {items.length > 0 && (
        <dl className="ui-detail-list">
          {items.map((it) => (
            <div key={it.label}>
              <dt>{it.label}</dt>
              <dd>{it.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {actions && <div className="ui-actions">{actions}</div>}
    </>
  );
}

/** Detail panel beside a list or table on wide screens. Selecting a row shows it here instead of opening a sheet. */
export function Inspector({ media, title, subtitle, ...body }: DetailProps) {
  return (
    <aside className="ui-inspector" aria-label="Details" aria-live="polite">
      <DetailHead media={media} title={title} subtitle={subtitle} />
      <DetailBody {...body} />
    </aside>
  );
}
