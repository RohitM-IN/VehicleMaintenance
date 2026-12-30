import { useEffect, useRef } from 'react';

/**
 * The phone's Back button closes whatever is open on top (sheet, dialog, menu) before it leaves the screen.
 * Browsers only report Back as a step through history, so each open layer owns one history entry. Closing
 * it any other way takes that entry out again, so no press of Back is ever wasted.
 */
interface Layer {
  /** Returns true when the layer stays open (it asked about unsaved input). */
  onBack: () => boolean;
}
const layers: Layer[] = [];
/** Entries of ours in the history right now, and whether a step back over them is under way. */
let entries = 0;
let stepping = false;
let queued: (() => void)[] = [];

function sync(): void {
  if (stepping) return; // runs again when the step lands
  while (entries < layers.length) window.history.pushState({ layer: ++entries }, '');
  if (entries > layers.length) {
    stepping = true;
    window.history.go(layers.length - entries);
    entries = layers.length;
    return;
  }
  if (!layers.length) {
    const run = queued;
    queued = [];
    run.forEach((f) => f());
  }
}
/** Closing waits a moment, so a layer that opens in place of another takes over its entry. */
const syncSoon = () => void window.setTimeout(sync, 0);

/** Changes to the address wait until our entries are gone; otherwise they would land on one of those. */
export function whenLayersClosed(write: () => void): void {
  if (!layers.length && !entries && !stepping) write();
  else queued.push(write);
}

/** Call once, before anything else listens for `popstate`: steps that belong to a layer stop here. */
export function installBackToClose(): void {
  // Reloaded while a sheet was open: its entry is still there, the sheet isn't.
  entries = (window.history.state as { layer?: number } | null)?.layer ?? 0;
  window.addEventListener('popstate', (e) => {
    if (stepping) {
      stepping = false;
      e.stopImmediatePropagation();
      sync();
      return;
    }
    const top = layers[layers.length - 1];
    if (!top || !entries) return;
    e.stopImmediatePropagation();
    entries--;
    if (!top.onBack()) remove(top);
    sync();
  });
  if (entries) syncSoon();
}

function remove(layer: Layer): void {
  const i = layers.indexOf(layer);
  if (i >= 0) layers.splice(i, 1);
}

/** While `open`, Back calls `onBack` instead of leaving the screen. */
export function useBackToClose(open: boolean, onBack: () => boolean): void {
  const ref = useRef(onBack);
  ref.current = onBack;
  useEffect(() => {
    if (!open) return;
    const layer: Layer = { onBack: () => ref.current() };
    layers.push(layer);
    sync();
    return () => {
      remove(layer);
      syncSoon();
    };
  }, [open]);
}
