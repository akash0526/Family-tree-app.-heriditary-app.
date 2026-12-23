import Link from 'next/link';
import styles from './atlas/atlas.module.css';

export default function NotFound() {
  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
      </div></header>
      <main style={{ padding: '4rem 1rem', textAlign: 'center', maxWidth: '400px', margin: '0 auto' }}>
        <h1 style={{ marginBottom: '1rem', fontSize: '3rem', lineHeight: 1.1 }}>404</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '2rem', fontSize: '1.125rem' }}>
          Page not found. The path you&apos;re looking for doesn&apos;t exist.
        </p>
        <Link href="/" className={styles.primary}>Back to the atlas</Link>
      </main>
    </div>
  );
}