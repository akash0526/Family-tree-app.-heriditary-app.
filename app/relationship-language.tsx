'use client';

import { useSyncExternalStore } from 'react';
import { kinshipLabel } from '../lib/kinship';
import type { KinshipLocale, RelationshipKey } from '../lib/kinship';
import styles from './relationship-language.module.css';

const storageKey = 'atlas-relationship-language';
const changed = 'atlas-relationship-language-change';
let inMemory: KinshipLocale = 'en';
let fallbackOnly = false;

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener('storage', notify);
  };
}

function readLocale(): KinshipLocale {
  if (!fallbackOnly) {
    try { return window.localStorage.getItem(storageKey) === 'ne' ? 'ne' : 'en'; } catch { /* Storage is optional. */ }
  }
  return inMemory;
}

function setLocale(locale: KinshipLocale) {
  inMemory = locale;
  try {
    window.localStorage.setItem(storageKey, locale);
    fallbackOnly = false;
  } catch {
    fallbackOnly = true;
  }
  window.dispatchEvent(new Event(changed));
}

const serverLocale = (): KinshipLocale => 'en';

export function useRelationshipLanguage() {
  return useSyncExternalStore(subscribe, readLocale, serverLocale);
}

export function RelationshipLanguage() {
  const locale = useRelationshipLanguage();
  return <label className={styles.language}>
    <span>{locale === 'ne' ? <span lang="ne">नाताको भाषा</span> : 'Relationship language'}</span>
    <select value={locale} aria-label="Relationship language / नाताको भाषा" onChange={(event) => setLocale(event.target.value === 'ne' ? 'ne' : 'en')}>
      <option value="en" lang="en">English</option>
      <option value="ne" lang="ne">नेपाली</option>
    </select>
  </label>;
}

export function RelationshipText({ term }: { term: RelationshipKey }) {
  const locale = useRelationshipLanguage();
  return <span lang={locale}>{kinshipLabel(term, locale)}</span>;
}
