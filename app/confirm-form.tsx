'use client';

import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import styles from './atlas/atlas.module.css';

/**
 * A destructive form that has to be confirmed in place.
 *
 * `window.confirm()` is avoided on purpose: it is blocked outright in some embedded
 * contexts and unstyled in others, and neither is reachable for keyboard and screen-reader
 * users who never see the dialog. Arming the submit button instead keeps the confirmation
 * in the accessibility tree, and the form still submits without JavaScript — the first click
 * is simply a no-op rather than an accident.
 */
export default function ConfirmForm({ action, idleLabel, confirmLabel, note, children }: {
  action: (formData: FormData) => Promise<void>;
  idleLabel: string;
  confirmLabel: string;
  note: string;
  children?: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [armed, setArmed] = useState(false);

  return <form ref={form} action={action}>
    {children}
    {armed && <p className={styles.confirmNote} role="status">{note}</p>}
    <span className={styles.confirmActions}>
      <button
        type="button"
        className={armed ? `${styles.primary} ${styles.danger}` : styles.secondary}
        onClick={() => { if (armed) form.current?.requestSubmit(); else setArmed(true); }}
      >
        {armed ? confirmLabel : idleLabel}
      </button>
      {armed && <button type="button" className={styles.secondary} onClick={() => setArmed(false)}>Keep it</button>}
    </span>
  </form>;
}
