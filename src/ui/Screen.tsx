import type { ReactNode } from 'react';

/**
 * Every screen: a navy header with the content on a rounded sheet that rides up over it. The header
 * scrolls away with the page, so nothing is pinned while screens animate. `banners` come first on the sheet.
 */
export function Screen({ top, hero, banners, children, center = false }: { top?: ReactNode; hero: ReactNode; banners?: ReactNode; children: ReactNode; center?: boolean }) {
  return (
    <div className="screen" data-center={center || undefined}>
      <header className="hero">
        {top}
        {hero}
      </header>
      <div className="body">
        <div className="body-in">
          {banners}
          {children}
        </div>
      </div>
    </div>
  );
}

/** Screen name with an optional line of context, and an optional control at the end (below it on phones). */
export function HeroTitle({ title, sub, small = false, children }: { title: string; sub?: ReactNode; small?: boolean; children?: ReactNode }) {
  return (
    <div className="hero-row">
      <div>
        <h1 className="hero-title" data-small={small || undefined}>
          {title}
        </h1>
        {sub && <p className="hero-sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
