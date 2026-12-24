'use client';

import { useSyncExternalStore } from 'react';
import { lookOptions, treeLookKey } from '../../lib/tree-look.ts';
import type { Look } from '../../lib/tree-look.ts';
import styles from './tree-controls.module.css';

/** Same storage shape as the movement preference, so a returning visitor gets both back. */
const changed = 'atlas-tree-look-change';
let inMemory: Look = 'paper';
let fallbackOnly = false;

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener('storage', notify);
  };
}

function readLook(): Look {
  if (!fallbackOnly) {
    try {
      const stored = window.localStorage.getItem(treeLookKey);
      if (stored !== null && lookOptions.some((option) => option.id === stored)) return stored as Look;
    } catch { /* Storage is optional. */ }
  }
  return inMemory;
}

function writeLook(look: Look) {
  inMemory = look;
  try {
    window.localStorage.setItem(treeLookKey, look);
    fallbackOnly = false;
  } catch {
    fallbackOnly = true;
  }
  window.dispatchEvent(new Event(changed));
}

const serverLook = (): Look => 'paper';

export function useTreeLook(): [Look, (look: Look) => void] {
  const look = useSyncExternalStore(subscribe, readLook, serverLook);
  return [look, writeLook];
}

/** The look sits beside the movement picker: one is how you travel, the other is what you see. */
export function TreeLookPicker({ value, onChange }: { value: Look; onChange: (look: Look) => void }) {
  const chosen = lookOptions.find((option) => option.id === value) ?? lookOptions[0];
  return <div className={styles.picker}>
    <div className={styles.pickerHead}>
      <span className={styles.pickerTitle}>How the tree looks</span>
      <span className={styles.pickerLine} aria-live="polite">{chosen.line}</span>
    </div>
    <div className={styles.modes} role="radiogroup" aria-label="Visual treatment for the tree">
      {lookOptions.map((option) => <label key={option.id} className={option.id === value ? `${styles.mode} ${styles.modeOn}` : styles.mode}>
        <input type="radio" name="tree-look" value={option.id} checked={option.id === value} onChange={() => onChange(option.id)} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </div>;
}
