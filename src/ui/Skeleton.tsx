import { useEffect, useState } from 'react';
import { motionValues } from '../design/tokens';

/**
 * True only once `active` has stayed true for `delay` ms. Loading UI that flashes for 100 ms looks
 * broken, so anything faster than ~300 ms shows nothing new (S8).
 */
export function useDelayedFlag(active: boolean, delay: number = motionValues.loadingDelayMs): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    const id = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(id);
  }, [active, delay]);
  return shown;
}

/** A softly pulsing block that holds the frame of the content that replaces it (no layout shift). */
export function Skeleton({ w = '100%', h, tone = 'page', radius }: { w?: string; h: string; tone?: 'page' | 'hero'; radius?: string }) {
  return <span className="ui-skeleton" data-tone={tone} style={{ width: w, height: h, borderRadius: radius }} aria-hidden="true" />;
}

/** A titled card, still loading. */
export function SkeletonCard({ h }: { h: string }) {
  return (
    <div className="ui-group" aria-hidden="true">
      <div className="ui-group-header">
        <Skeleton w="130px" h="24px" />
      </div>
      <Skeleton h={h} radius="var(--radius-card)" />
    </div>
  );
}
