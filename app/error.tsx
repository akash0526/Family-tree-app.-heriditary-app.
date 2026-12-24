'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import styles from './atlas/atlas.module.css';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application error:', error);
  }, [error]);

  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
      </div></header>
      <main className="error-page" style={{ padding: '3rem', textAlign: 'center', maxWidth: '400px', margin: '0 auto' }}>
        <h1 style={{ marginBottom: '1rem', fontSize: '1.5rem' }}>Something went wrong</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '1.5rem' }}>
          This page hit an unexpected error and nothing was rendered. Nothing has been reported to
          us automatically — reloading is safe, and if it keeps happening please contact us with
          the reference below.
        </p>
        <button onClick={reset} className={styles.primary}>Try again</button>
        {error.digest ? (
          <p style={{ marginTop: '1rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
            Reference: <code>{error.digest}</code>
          </p>
        ) : null}
        <p style={{ marginTop: '1rem', fontSize: '0.875rem', color: 'var(--muted)' }}>
          Or <Link href="/" className={styles.secondary}>go back to the atlas</Link>
        </p>
      </main>
    </div>
  );
}