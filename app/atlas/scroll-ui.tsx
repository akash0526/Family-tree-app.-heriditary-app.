'use client';

import { useSyncExternalStore } from 'react';
import { scrollModeKey, scrollOptions, depths } from '../../lib/tree-motion.ts';
import type { Depth, GenerationBand, ScrollMode } from '../../lib/tree-motion.ts';
import styles from './tree-controls.module.css';

/**
 * The chosen way of travelling is remembered on this device, in the same shape as the
 * relationship-language preference: `useSyncExternalStore` over localStorage, with a stable
 * server snapshot so the prerendered HTML never disagrees with the first client read.
 */
const changed = 'atlas-tree-scroll-change';
let inMemory: ScrollMode = 'free';
let fallbackOnly = false;

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener('storage', notify);
  };
}

function readMode(): ScrollMode {
  if (!fallbackOnly) {
    try {
      const stored = window.localStorage.getItem(scrollModeKey);
      if (isStoredMode(stored)) return stored;
    } catch { /* Storage is optional. */ }
  }
  return inMemory;
}

function isStoredMode(value: string | null): value is ScrollMode {
  return value !== null && scrollOptions.some((option) => option.id === value);
}

function writeMode(mode: ScrollMode) {
  inMemory = mode;
  try {
    window.localStorage.setItem(scrollModeKey, mode);
    fallbackOnly = false;
  } catch {
    fallbackOnly = true;
  }
  window.dispatchEvent(new Event(changed));
}

/** Stable server snapshot: the prerendered HTML must not guess a stored preference. */
const serverMode = (): ScrollMode => 'free';

export function useScrollMode(): [ScrollMode, (mode: ScrollMode) => void] {
  const mode = useSyncExternalStore(subscribe, readMode, serverMode);
  return [mode, writeMode];
}

/** The picker. Real radio inputs, so keyboard and screen readers get a group, not a menu. */
export function ScrollModePicker({ value, onChange }: { value: ScrollMode; onChange: (mode: ScrollMode) => void }) {
  const chosen = scrollOptions.find((option) => option.id === value) ?? scrollOptions[0];
  return <div className={styles.picker}>
    <div className={styles.pickerHead}>
      <span className={styles.pickerTitle}>Moving through the tree</span>
      <span className={styles.pickerLine} aria-live="polite">{chosen.line}</span>
    </div>
    <div className={styles.modes} role="radiogroup" aria-label="How you want to scroll the tree">
      {scrollOptions.map((option) => <label key={option.id} className={option.id === value ? `${styles.mode} ${styles.modeOn}` : styles.mode}>
        <input type="radio" name="tree-scroll-mode" value={option.id} checked={option.id === value}
          onChange={() => onChange(option.id)} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </div>;
}

/** Generations mode: a rail of stops, oldest at the top, with "your generation" marked. */
export function GenerationRail({ bands, index, anchor, name, onJump }: {
  bands: readonly GenerationBand[]; index: number; anchor: number; name: (id: string) => string; onJump: (at: number) => void;
}) {
  return <ol className={styles.rail} aria-label="Generations in this tree">
    {bands.map((band, at) => <li key={band.id}>
      <button type="button" data-on={at === index || undefined} aria-current={at === index ? 'step' : undefined} onClick={() => onJump(at)}>
        <span className={styles.railDot} aria-hidden="true">{at === anchor ? '★' : at + 1}</span>
        <span className={styles.railText}>
          <strong>{at === anchor ? 'Your generation' : at < anchor ? `${anchor - at} above you` : `${at - anchor} below you`}</strong>
          <small>{band.ids.map(name).join(' · ')}</small>
        </span>
      </button>
    </li>)}
  </ol>;
}

/** Thread mode: the route as stops, with the sentence for the current one. */
export function ThreadRail({ stops, index, line, onJump }: {
  stops: readonly string[]; index: number; line: string; onJump: (at: number) => void;
}) {
  return <div className={styles.thread}>
    <p className={styles.threadLine} aria-live="polite">{line}</p>
    <ol className={styles.stops} aria-label="Stops on this family thread">
      {stops.map((label, at) => <li key={`${label}-${at}`}>
        <button type="button" data-on={at === index || undefined} aria-current={at === index ? 'step' : undefined} onClick={() => onJump(at)}>
          <span className={styles.railDot} aria-hidden="true">{at === 0 ? '●' : at === stops.length - 1 ? '◆' : '·'}</span>
          <span className={styles.railText}><strong>{label}</strong></span>
        </button>
      </li>)}
    </ol>
  </div>;
}

/** Peel mode: which layer you are looking at, and what it will show next. */
export function DepthGauge({ depth }: { depth: Depth }) {
  const next = depths[depths.indexOf(depth) + 1];
  return <div className={styles.gauge} aria-label="How close you are">
    <div className={styles.gaugeBars} aria-hidden="true">
      {depths.map((level) => <span key={level.id} data-on={level.id === depth.id || undefined} />)}
    </div>
    <p className={styles.gaugeText}><strong>{depth.label}</strong><small>{depth.note}{next ? ` Scroll in for “${next.label}”.` : ' You are as close as this tree gets.'}</small></p>
  </div>;
}

/** Shared by every mode: the people you have already looked at, newest first. */
export function TrailStrip({ ids, name, onSelect }: { ids: readonly string[]; name: (id: string) => string; onSelect: (id: string) => void }) {
  if (ids.length < 2) return null;
  return <div className={styles.trail} aria-label="Where you have been">
    <span className={styles.trailLabel}>Where you have been</span>
    <ul role="list">{ids.map((id, at) => <li key={id}>
      <button type="button" data-newest={at === 0 || undefined} onClick={() => onSelect(id)}>{name(id)}</button>
    </li>)}</ul>
  </div>;
}

/** Inertia mode: who the tree settled on. Says nothing when the view landed on empty sky. */
export function LandedLine({ name, relation }: { name: string | null; relation: string | null }) {
  if (!name) return <p className={styles.landed} aria-live="polite">You are between branches — fling again, or pick a person from the list.</p>;
  return <p className={styles.landed} aria-live="polite">You landed on <strong>{name}</strong>{relation ? <>, your <span>{relation}</span></> : null}.</p>;
}
