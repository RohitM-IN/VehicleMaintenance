import type { ReactNode } from 'react';

export type RingTone = 'overdue' | 'soon' | 'ok' | 'none';

/** Icon inside a progress ring: how much of a reminder's interval is used. The colour follows the status. */
export function Ring({ value, tone, children }: { value: number; tone: RingTone; children: ReactNode }) {
  const circle = { cx: 22, cy: 22, r: 20, fill: 'none', strokeWidth: 3.5 };
  return (
    <span className="ui-ring" data-tone={tone}>
      <svg className="ui-ring-track" viewBox="0 0 44 44" aria-hidden="true">
        <circle {...circle} className="ui-ring-base" />
        {tone !== 'none' && (
          <circle
            {...circle}
            className="ui-ring-fill"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={100}
            strokeDashoffset={tone === 'overdue' ? 0 : Math.max(2, 100 - value * 100)}
            transform="rotate(-90 22 22)"
          />
        )}
      </svg>
      {children}
    </span>
  );
}

/** Slim upright gauge beside a fill-up: its mileage against the best one. Empty for a partial fill. */
export function Level({ value }: { value: number }) {
  return (
    <span className="ui-level" aria-hidden="true">
      <span style={{ height: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </span>
  );
}
