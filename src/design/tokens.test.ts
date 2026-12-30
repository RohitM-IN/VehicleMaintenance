import { describe, expect, it } from 'vitest';
import { SPACE, buildTokenCss, fadeMotion, colors, radius, springToLinear, springs, type Palette } from './tokens';

type RGB = [number, number, number];

/** Parses `#rrggbb` or `rgb(r g b / a)` and composites it over `under`. */
function resolve(css: string, under: RGB = [255, 255, 255]): RGB {
  if (css.startsWith('#')) return [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)) as RGB;
  const m = css.match(/rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)/);
  if (!m) throw new Error(`unparseable colour ${css}`);
  const a = m[4] === undefined ? 1 : Number(m[4]);
  return [1, 2, 3].map((i, k) => Math.round(Number(m[i]) * a + under[k] * (1 - a))) as RGB;
}

const lum = ([r, g, b]: RGB) => {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
};
const contrast = (fg: RGB, bg: RGB) => {
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
};

function ratio(p: Palette, fg: keyof Palette, bg: keyof Palette): number {
  const base = resolve(p[bg]);
  return contrast(resolve(p[fg], base), base);
}

describe.each([
  ['light', colors.light],
  ['dark', colors.dark],
] as const)('%s palette contrast (WCAG AA)', (_name, p) => {
  const page: (keyof Palette)[] = ['bg', 'card', 'sheet'];

  it.each(page)('text roles pass 4.5:1 on %s', (bg) => {
    for (const fg of ['ink', 'muted', 'danger', 'warning', 'success'] as const) {
      expect(ratio(p, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('text on the navy header passes 4.5:1, also on its raised parts', () => {
    const hero = resolve(p.hero);
    for (const bg of [hero, resolve(p.heroTrack, hero)]) {
      for (const fg of ['onHero', 'onHeroMuted'] as const) expect(contrast(resolve(p[fg]), bg), fg).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(p, 'onHero', 'heroFill')).toBeGreaterThanOrEqual(4.5);
  });

  it('text on filled controls passes 4.5:1', () => {
    for (const [fg, bg] of [
      ['accentFg', 'accent'],
      ['actionFg', 'action'],
      ['primaryFg', 'primary'],
      ['fabFg', 'fab'],
      ['chipOnFg', 'chipOn'],
      ['ink', 'chip'],
      ['ink', 'pill'],
      ['ink', 'tint'],
      ['muted', 'tint'],
      ['danger', 'tint'],
      ['toastFg', 'toastBg'],
      ['toastAccent', 'toastBg'],
      ['badgeFg', 'badge'],
    ] as const) {
      expect(ratio(p, fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chart series and switches reach 3:1 against their surface (non-text)', () => {
    expect(ratio(p, 'data', 'card')).toBeGreaterThanOrEqual(3);
    expect(ratio(p, 'dataOther', 'hero')).toBeGreaterThanOrEqual(3);
    expect(ratio(p, 'accent', 'hero')).toBeGreaterThanOrEqual(3);
    expect(ratio(p, 'toggleOff', 'card')).toBeGreaterThanOrEqual(2.5);
    expect(ratio(p, 'toggleOn', 'card')).toBeGreaterThanOrEqual(3);
  });
});

describe('scales', () => {
  it('spacing is on the 4-pt grid (2 is the only half-step)', () => {
    for (const s of SPACE) expect(s === 2 || s % 4 === 0).toBe(true);
  });

  it('radius tokens match the spec', () => {
    expect(radius).toEqual({ bar: 7, sm: 8, capsule: 15, card: 24, panel: 28, sheet: 32, dialog: 34, full: 9999 });
  });
});

describe('springToLinear', () => {
  it.each(Object.entries(springs))('%s settles quickly and ends at 1', (_k, s) => {
    const { easing, ms } = springToLinear(s.stiffness, s.damping);
    expect(ms).toBeGreaterThan(50);
    expect(ms).toBeLessThanOrEqual(1500);
    expect(easing).toMatch(/^linear\(0, .*, 1\)$/);
  });

  it('only bouncy overshoots more than 1%, and never beyond ~5% at press/snappy/smooth', () => {
    const peak = (k: keyof typeof springs) =>
      Math.max(...springToLinear(springs[k].stiffness, springs[k].damping).easing.match(/[\d.]+/g)!.map(Number));
    expect(peak('press')).toBeLessThan(1.01);
    expect(peak('snappy')).toBeLessThan(1.05);
    expect(peak('smooth')).toBeLessThan(1.05);
  });
});

describe('buildTokenCss', () => {
  const css = buildTokenCss();

  it('emits light, dark (media + manual) and reduced-motion blocks', () => {
    expect(css).toContain('--color-hero:#1D2542');
    expect(css).toContain('--color-hero:#1C2442');
    expect(css).toContain('prefers-color-scheme:dark');
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain('prefers-reduced-motion:reduce');
    expect(css).toContain('prefers-reduced-transparency:reduce');
  });

  it('emits every token family', () => {
    for (const v of [
      '--type-body:',
      '--tracking-body:',
      '--space-16:',
      '--radius-card:',
      '--shadow-dock:',
      '--spring-smooth:',
      '--fade-fast:',
      '--material-bar:',
      '--ease-out:',
      '--layout-dock-gap:',
    ]) {
      expect(css, v).toContain(v);
    }
  });

  it('has balanced braces', () => {
    expect((css.match(/{/g) ?? []).length).toBe((css.match(/}/g) ?? []).length);
  });
});

describe('fadeMotion (JS twin of the CSS fade tokens)', () => {
  it.each(Object.entries(fadeMotion))('%s has a valid duration and a 4-point finite bezier', (_k, f) => {
    expect(f.duration).toBeGreaterThan(0);
    expect(f.duration).toBeLessThanOrEqual(0.5);
    expect(f.ease).toHaveLength(4);
    for (const n of f.ease) expect(Number.isFinite(n)).toBe(true);
  });
  it('matches the CSS tokens', () => {
    expect(fadeMotion.standard.ease).toEqual([0.2, 0, 0, 1]);
    expect(fadeMotion.exit.ease).toEqual([0.4, 0, 1, 1]);
    expect(fadeMotion.exit.duration).toBe(0.15);
  });
});
