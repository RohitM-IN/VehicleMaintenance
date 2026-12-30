/**
 * Design tokens: the single source of truth for every visual and motion value (DESIGN.md S3 and S5).
 *
 * Components and screens must not contain raw colours, font sizes, spacing, radii, shadows or
 * durations. They use the CSS variables this file emits (`var(--space-16)`, `var(--color-accent)`,
 * `var(--spring-smooth)` …) or, for JS-driven motion, the typed exports below (`spring.smooth`).
 *
 * `installTokens()` writes the variables into one <style> tag before React renders, so there is no
 * flash and no second file to keep in sync. `buildTokenCss()` is pure so it can be tested.
 *
 * Not expressible as variables (CSS limitation): media-query breakpoints. Use `breakpoints` below
 * as the documented values.
 */

/* ------------------------------------------------------------------ */
/* Spacing (S3.3): 4-pt grid                                           */
/* ------------------------------------------------------------------ */

export const SPACE = [2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80] as const;

/** Fixed geometry in px: it does not grow with the text size, so large text gets the room instead. */
export const layout = {
  /** Minimum tappable size, even when the visible control is smaller. */
  hit: 44,
  /** Page margin around the cards. */
  margin: 16,
  /** Text inset of the header and of section titles. */
  inset: 22,
  /** How far the content sheet rides up over the header; also its corner radius. */
  overlap: 32,
  /** Tab bar and add button. */
  dock: 66,
  dockGap: 20,
  sidebar: 248,
  inspector: 348,
  /** Side panel on tablets. */
  panel: 320,
  /** Widest content column on very large screens. */
  wide: 1280,
  dialog: 480,
} as const;

/** Documented media-query breakpoints (px). Variables can't be used inside `@media`. */
export const breakpoints = {
  /** Tablet: two columns, a detail panel beside lists, forms as centred dialogs. */
  wide: 740,
  /** Desktop: sidebar instead of the tab bar, tables instead of lists. */
  desktop: 1080,
  /** Wide enough for a six-column table plus a detail panel. */
  inspector: 1240,
} as const;

/* ------------------------------------------------------------------ */
/* Radius (S3.4)                                                       */
/* ------------------------------------------------------------------ */

/** Soft and generous: pills for controls, 24 for cards, 32 for the content sheet, 34 for dialogs. */
export const radius = { bar: 7, sm: 8, capsule: 15, card: 24, panel: 28, sheet: 32, dialog: 34, full: 9999 } as const;

/* ------------------------------------------------------------------ */
/* Typography (S3.1): Onest, scaled in rem                              */
/* ------------------------------------------------------------------ */

// Self-hosted via @fontsource-variable (src/design/fonts.ts): works offline, no third-party request.
// Onest has no rupee sign, so a one-glyph font supplies it instead of whatever the system would pick.
const FONT_SANS = '"Onest Variable", "Vehicle Log Rupee", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** [size px, line-height px, weight, tracking em] */
export const type = {
  /** The odometer. */
  display: [74, 74, 600, -0.062],
  displayWide: [84, 84, 600, -0.062],
  /** "Vehicle Log" on the welcome and sign-in screens. */
  wordmark: [56, 58, 600, -0.055],
  /** Total spent on Reports. */
  total: [46, 48, 600, -0.055],
  h1: [42, 46, 600, -0.05],
  h1Sub: [34, 38, 600, -0.045],
  figure: [26, 32, 600, -0.045],
  title1: [24, 30, 600, -0.035],
  title2: [21, 26, 600, -0.03],
  title3: [19, 24, 600, -0.03],
  button: [18, 22, 600, -0.014],
  strong: [17, 22, 600, -0.014],
  body: [17, 22, 400, -0.014],
  callout: [16, 21, 500, -0.01],
  subhead: [15, 20, 400, -0.006],
  footnote: [14, 18, 400, 0],
  caption: [13, 17, 400, 0],
  micro: [12, 16, 500, -0.01],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type TypeToken = keyof typeof type;

/* ------------------------------------------------------------------ */
/* Colour (S3.2): semantic roles, light + dark                         */
/* ------------------------------------------------------------------ */
/*
 * Dusk + lilac. A deep navy header carries every screen in both themes; content sits on a sheet that
 * is pale lilac-grey in light and near-black navy in dark. Lilac is the one accent, used where it can
 * sit on navy. Status colours come in pairs: a text shade that passes 4.5:1 and a stronger mark
 * for rings and icons.
 */

export interface Palette {
  /** Header (and desktop sidebar). */
  hero: string;
  onHero: string;
  onHeroMuted: string;
  /** Unselected bars and round buttons on the header. */
  heroFill: string;
  /** Track of a segmented control on the header. */
  heroTrack: string;
  accent: string;
  accentFg: string;
  /** The page under the cards. */
  bg: string;
  card: string;
  /** Bottom sheets and dialogs. */
  sheet: string;
  ink: string;
  muted: string;
  line: string;
  /** Round icon backgrounds, quiet buttons, the selected row. */
  tint: string;
  /** Small filled buttons (Done). */
  action: string;
  actionFg: string;
  /** The one main button of a form. */
  primary: string;
  primaryFg: string;
  /** Round add button. */
  fab: string;
  fabFg: string;
  chip: string;
  chipOn: string;
  chipOnFg: string;
  /** Selected pill of a segmented control on the page. */
  pill: string;
  danger: string;
  dangerMark: string;
  warning: string;
  warningMark: string;
  success: string;
  successMark: string;
  /** Chart colours on the page: mileage and category bars, then the service series on the header. */
  data: string;
  dataOther: string;
  toggleOff: string;
  toggleOn: string;
  toastBg: string;
  toastFg: string;
  toastAccent: string;
  /** Overdue dot and count. */
  badge: string;
  badgeFg: string;
  thumb: string;
  scrim: string;
  press: string;
}

export const colors: { light: Palette; dark: Palette } = {
  light: {
    hero: '#1D2542',
    onHero: '#F6F5FA',
    onHeroMuted: '#B3BAD6',
    heroFill: '#343E63',
    heroTrack: 'rgb(255 255 255 / 0.08)',
    accent: '#CFC2FF',
    accentFg: '#231B45',
    bg: '#F4F4F7',
    card: '#FFFFFF',
    sheet: '#F4F4F7',
    ink: '#191D2E',
    muted: '#5D6276',
    line: '#E7E8EE',
    tint: '#E7E9F3',
    action: '#1D2542',
    actionFg: '#FFFFFF',
    primary: '#1D2542',
    primaryFg: '#FFFFFF',
    fab: '#1D2542',
    fabFg: '#CFC2FF',
    chip: '#FFFFFF',
    chipOn: '#1D2542',
    chipOnFg: '#FFFFFF',
    pill: '#FFFFFF',
    danger: '#B42D1B',
    dangerMark: '#DB4630',
    warning: '#7F4C07',
    warningMark: '#E9A23B',
    success: '#14704A',
    successMark: '#1C8A5C',
    data: '#6A57C7',
    dataOther: '#7482BC',
    toggleOff: '#8E94AA',
    toggleOn: '#6A57C7',
    toastBg: '#2A345A',
    toastFg: '#F1F2F9',
    toastAccent: '#CFC2FF',
    badge: '#FF6B52',
    badgeFg: '#2A0A04',
    thumb: '#FFFFFF',
    scrim: 'rgb(8 16 20 / 0.46)',
    press: 'rgb(25 29 46 / 0.05)',
  },
  dark: {
    hero: '#1C2442',
    onHero: '#F1F2F9',
    onHeroMuted: '#A9B2D2',
    heroFill: '#36416A',
    heroTrack: 'rgb(255 255 255 / 0.08)',
    accent: '#CFC2FF',
    accentFg: '#231B45',
    bg: '#0D111E',
    card: '#181E31',
    sheet: '#121728',
    ink: '#EEF0F8',
    muted: '#A3ABC4',
    line: '#272E47',
    tint: '#323D63',
    action: '#303B62',
    actionFg: '#F1F2F9',
    primary: '#CFC2FF',
    primaryFg: '#231B45',
    fab: '#CFC2FF',
    fabFg: '#231B45',
    chip: '#181E31',
    chipOn: '#CFC2FF',
    chipOnFg: '#231B45',
    pill: '#3A456F',
    danger: '#FF9A87',
    dangerMark: '#F0715C',
    warning: '#F0BE74',
    warningMark: '#E0A04A',
    success: '#7FD6AC',
    successMark: '#57BE8D',
    data: '#CFC2FF',
    dataOther: '#7684BE',
    toggleOff: '#5E6995',
    toggleOn: '#8F7BE8',
    toastBg: '#2A345A',
    toastFg: '#F1F2F9',
    toastAccent: '#CFC2FF',
    badge: '#FF6B52',
    badgeFg: '#2A0A04',
    thumb: '#FFFFFF',
    scrim: 'rgb(3 5 12 / 0.66)',
    press: 'rgb(238 240 248 / 0.05)',
  },
};

/* ------------------------------------------------------------------ */
/* Elevation and materials (S3.5): base, raised, overlay               */
/* ------------------------------------------------------------------ */

const elevation = {
  light: {
    dock: '0 10px 30px -8px rgb(15 25 35 / 0.26), inset 0 0 0 1px rgb(140 155 205 / 0.12)',
    fab: '0 10px 26px -8px rgb(15 25 35 / 0.45)',
    pill: '0 2px 6px rgb(15 25 35 / 0.12)',
    overlay: '0 12px 30px -8px rgb(5 8 20 / 0.5)',
  },
  dark: {
    dock: '0 10px 30px -8px rgb(0 0 0 / 0.5), inset 0 0 0 1px rgb(140 155 205 / 0.12)',
    fab: '0 10px 26px -8px rgb(0 0 0 / 0.5)',
    pill: '0 2px 6px rgb(0 0 0 / 0.2)',
    overlay: '0 12px 30px -8px rgb(0 0 0 / 0.6)',
  },
} as const;

const material = {
  light: { bar: 'rgb(255 255 255 / 0.88)', barSolid: '#FFFFFF' },
  dark: { bar: 'rgb(30 37 60 / 0.86)', barSolid: '#1E253C' },
} as const;

const MATERIAL_FILTER = 'blur(20px) saturate(160%)';

export const zIndex = { base: 0, bar: 10, sheet: 30, toast: 40 } as const;

/** Icons: one family, one stroke weight (S3.6). */
export const icon = { stroke: 2, sm: 18, md: 20, lg: 24 } as const;

/* ------------------------------------------------------------------ */
/* Motion (S5): springs for movement, timed curves for opacity/colour   */
/* ------------------------------------------------------------------ */

/** Mass-1 stiffness/damping, matching `motion` (Framer Motion) `type: "spring"`. */
export const springs = {
  press: { stiffness: 987, damping: 63 },
  snappy: { stiffness: 439, damping: 38 },
  /** Whole screens: critically damped, so an edge never overshoots and shows what is behind it. */
  page: { stiffness: 300, damping: 34.7 },
  smooth: { stiffness: 247, damping: 27 },
  gentle: { stiffness: 131, damping: 19 },
  bouncy: { stiffness: 158, damping: 16 },
} as const;

export type SpringToken = keyof typeof springs;

/** Ready-to-spread transition objects for `motion`: `<motion.div transition={spring.smooth} />`. */
export const spring = Object.fromEntries(
  Object.entries(springs).map(([k, v]) => [k, { type: 'spring' as const, ...v, mass: 1 }])
) as { [K in SpringToken]: { type: 'spring'; stiffness: number; damping: number; mass: 1 } };

/** Curves for CSS-driven movement: `out` glides to rest, `spring` lands with a small overshoot. */
export const ease = { out: 'cubic-bezier(0.32, 0.72, 0, 1)', spring: 'cubic-bezier(0.34, 1.45, 0.5, 1)' } as const;

export const fade = {
  fast: { ms: 120, ease: 'cubic-bezier(0.2, 0, 0, 1)' },
  standard: { ms: 200, ease: 'cubic-bezier(0.2, 0, 0, 1)' },
  exit: { ms: 150, ease: 'cubic-bezier(0.4, 0, 1, 1)' },
  colorState: { ms: 180, ease: 'cubic-bezier(0.4, 0, 0.2, 1)' },
} as const;

/** `motion`-ready versions of the fade tokens (seconds + bezier points), derived from `fade` so JS and CSS can't drift. */
const bezier = (css: string) => css.match(/-?\d*\.?\d+/g)!.map(Number) as [number, number, number, number];
export const fadeMotion = {
  fast: { duration: fade.fast.ms / 1000, ease: bezier(fade.fast.ease) },
  standard: { duration: fade.standard.ms / 1000, ease: bezier(fade.standard.ease) },
  exit: { duration: fade.exit.ms / 1000, ease: bezier(fade.exit.ease) },
  /** Checkmark stroke draw (S5.4: 300 ms). */
  draw: { duration: 0.3, ease: bezier(fade.standard.ease) },
} as const;

/** Press, enter and exit values (S5.3, S6.1). */
export const motionValues = {
  pressScaleButton: 0.95,
  pressScaleIcon: 0.88,
  pressDimIcon: 0.6,
  /** Primary/secondary button brightness while pressed. */
  pressBrightness: 0.92,
  /** Pointer-hover lift on filled controls (hover-capable devices only). */
  hoverBrightness: 1.06,
  enterScale: 0.96,
  exitScale: 0.96,
  /** Enter offsets are 8-24pt, not whole screens. */
  enterOffsetSm: 8,
  enterOffsetMd: 16,
  enterOffsetLg: 24,
  /** New content in a surface that is already open. */
  swapMs: 260,
  staggerMs: 25,
  staggerMax: 6,
  /** Skeleton: delay before showing (S8: nothing under ~300 ms) and shimmer loop. */
  loadingDelayMs: 300,
  shimmerMs: 1200,
  /** Indeterminate spinner rotation (linear is allowed for indeterminate progress). */
  spinnerMs: 800,
  toastMs: 4000,
  undoMs: 5000,
  /** Reduce Motion crossfade replaces slides and zooms (S5.6). */
  reducedFadeMs: 200,
} as const;

/** Haptic semantics (S6.3). Patterns are `navigator.vibrate` ms; consumed by `haptics.ts` in step 3. */
export const haptics = {
  selection: [4],
  impactLight: [8],
  impactMedium: [14],
  impactSoft: [6],
  success: [10, 40, 12],
  warning: [14, 50, 14],
  error: [18, 40, 18, 40, 18],
  /** Never two haptics within this window. */
  minGapMs: 100,
} as const;

export const shake = { cycles: 3, distance: 6, ms: 300 } as const;

/**
 * Converts a mass-1 spring into a CSS `linear()` easing plus its settle time, so CSS-driven states
 * (press, toggles) use the same physics as `motion`-driven ones. Overshoot is preserved.
 */
export function springToLinear(stiffness: number, damping: number): { easing: string; ms: number } {
  const w0 = Math.sqrt(stiffness);
  const z = damping / (2 * Math.sqrt(stiffness));
  const x = (t: number): number => {
    if (Math.abs(z - 1) < 1e-3) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
    if (z < 1) {
      const wd = w0 * Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
    }
    const s = Math.sqrt(z * z - 1);
    const r1 = -w0 * (z - s);
    const r2 = -w0 * (z + s);
    return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
  };
  // Settle time: last instant the curve is more than 0.2% from the target.
  let settle = 0.05;
  for (let t = 0; t < 3; t += 0.001) if (Math.abs(x(t) - 1) > 0.002) settle = t;
  const points = Math.max(12, Math.min(48, Math.round(settle * 80)));
  const samples = Array.from({ length: points }, (_, i) => +x(((i + 1) / points) * settle).toFixed(3));
  samples[samples.length - 1] = 1;
  return { easing: `linear(0, ${samples.join(', ')})`, ms: Math.round(settle * 1000) };
}

/* ------------------------------------------------------------------ */
/* CSS generation                                                       */
/* ------------------------------------------------------------------ */

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
const rem = (px: number) => `${+(px / 16).toFixed(4)}rem`;

function paletteVars(p: Palette, e: Record<string, string>, m: { bar: string; barSolid: string }): string {
  const lines = Object.entries(p).map(([k, v]) => `--color-${kebab(k)}:${v};`);
  for (const [k, v] of Object.entries(e)) lines.push(`--shadow-${k}:${v};`);
  lines.push(`--material-bar:${m.bar};`, `--material-bar-solid:${m.barSolid};`);
  return lines.join('');
}

export function buildTokenCss(): string {
  const root: string[] = [];

  root.push(`--font-sans:${FONT_SANS};`);
  for (const [name, [size, line, weight, track]] of Object.entries(type)) {
    const n = kebab(name);
    root.push(
      `--type-${n}:${weight} ${rem(size)}/${rem(line)} var(--font-sans);--tracking-${n}:${track}em;`
    );
  }

  for (const s of SPACE) root.push(`--space-${s}:${rem(s)};`);
  for (const [k, v] of Object.entries(layout)) root.push(`--layout-${kebab(k)}:${v}px;`);

  for (const [k, v] of Object.entries(radius)) root.push(`--radius-${k}:${v}px;`);

  for (const [k, v] of Object.entries(zIndex)) root.push(`--z-${k}:${v};`);
  for (const [k, v] of Object.entries(icon)) root.push(`--icon-${kebab(k)}:${k === 'stroke' ? v : rem(v)};`);

  for (const [k, { easing, ms }] of Object.entries(
    Object.fromEntries(Object.entries(springs).map(([n, v]) => [n, springToLinear(v.stiffness, v.damping)]))
  )) {
    root.push(`--spring-${k}:${easing};--spring-${k}-ms:${ms}ms;`);
  }
  for (const [k, v] of Object.entries(fade)) root.push(`--fade-${kebab(k)}:${v.ms}ms ${v.ease};`, `--fade-${kebab(k)}-ms:${v.ms}ms;`);
  root.push(`--ease-fade:${fade.standard.ease};--ease-out:${ease.out};--ease-spring:${ease.spring};`);

  for (const [k, v] of Object.entries(motionValues)) {
    const unit = /Ms$/.test(k) ? 'ms' : /^enterOffset/.test(k) ? 'px' : '';
    root.push(`--motion-${kebab(k)}:${v}${unit};`);
  }
  root.push('--motion-distance:1;', '--opacity-disabled:0.45;', `--shake-distance:${shake.distance}px;--shake-ms:${shake.ms}ms;`);
  root.push('--hairline:1px;', '--focus-width:2.5px;', '--focus-offset:2px;', `--material-filter:${MATERIAL_FILTER};`);

  const light = paletteVars(colors.light, elevation.light, material.light);
  const dark = paletteVars(colors.dark, elevation.dark, material.dark);

  // Type utility classes: one class sets font + tracking so the pair can't drift apart.
  const typeClasses = Object.keys(type)
    .map((name) => {
      const n = kebab(name);
      return `.t-${n}{font:var(--type-${n});letter-spacing:var(--tracking-${n});}`;
    })
    .join('');

  return [
    `:root{color-scheme:light dark;${root.join('')}${light}}`,
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;${dark}}}`,
    `:root[data-theme="light"]{color-scheme:light;}`,
    `:root[data-theme="dark"]{color-scheme:dark;${dark}}`,
    // Reduce Motion (S5.6): slides, zooms and bounce collapse to short crossfades; haptics stay.
    `@media (prefers-reduced-motion:reduce){:root{--motion-distance:0;--motion-enter-scale:1;--motion-exit-scale:1;--motion-stagger-ms:0ms;${Object.keys(springs)
      .map((k) => `--spring-${k}:var(--ease-fade);--spring-${k}-ms:${motionValues.reducedFadeMs}ms;`)
      .join('')}}}`,
    // Reduce Transparency: materials become solid.
    `@media (prefers-reduced-transparency:reduce){:root{--material-bar:var(--material-bar-solid);--material-filter:none;}}`,
    // Increase Contrast: stronger separators and secondary labels.
    `@media (prefers-contrast:more){:root{--color-line:var(--color-muted);--color-muted:var(--color-ink);--color-on-hero-muted:var(--color-on-hero);}}`,
    `.tnum{font-variant-numeric:tabular-nums;}`,
    typeClasses,
  ].join('\n');
}

/** Writes the tokens into <head>. Idempotent. Call before the first React render. */
export function installTokens(): void {
  if (typeof document === 'undefined' || document.getElementById('design-tokens')) return;
  const style = document.createElement('style');
  style.id = 'design-tokens';
  style.textContent = buildTokenCss();
  document.head.prepend(style);
}

/** True when the OS asks for reduced motion. For JS-driven animation (e.g. `motion`). */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
