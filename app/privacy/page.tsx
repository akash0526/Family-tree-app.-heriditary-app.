import type { Metadata } from 'next';
import Link from 'next/link';
import styles from '../atlas/atlas.module.css';

export const metadata: Metadata = {
  title: 'Privacy Policy · Family Atlas',
  robots: { index: true },
};

export default function PrivacyPage() {
  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
      </div></header>
      <main style={{ maxWidth: '720px', margin: '0 auto', padding: '2rem 1rem' }}>
        <h1 style={{ marginBottom: '1.5rem', fontSize: '2rem' }}>Privacy Policy</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '2rem' }}>
          Last updated: {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
        </p>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Data We Collect</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li><strong>Account data:</strong> Email, name (from Google/Facebook OAuth), display name you provide</li>
            <li><strong>Connections:</strong> Relationships you confirm with other users (stored in your private connections)</li>
            <li><strong>Invitations:</strong> Email addresses you invite (stored for 7 days maximum, then automatically deleted)</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>How We Use Your Data</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>Show your confirmed connections to you and your connections only</li>
            <li>Send invitation emails via Supabase (we do not send marketing emails)</li>
            <li>No advertising, no tracking, no third-party data sharing, no analytics by default</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Data Storage & Security</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>All data stored in Supabase (PostgreSQL) with Row Level Security — you only see your own data</li>
            <li>Invitations expire automatically after 7 days</li>
            <li>No service-role keys in the application — all database access via your user session</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Your Rights (GDPR / CCPA)</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li><a href="/api/user/export" style={{ color: 'var(--accent)' }}>Export your data</a> — download all your account data as JSON</li>
            <li><a href="/api/user/delete" style={{ color: 'var(--accent)' }}>Delete your account</a> — permanently remove your data</li>
            <li>Revoke any connection anytime in <Link href="/connections" style={{ color: 'var(--accent)' }}>Connections</Link></li>
            <li>Revoke pending invitations anytime in <Link href="/connections" style={{ color: 'var(--accent)' }}>Connections</Link></li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Contact</h2>
          <p>Questions about this policy or your data: <a href="mailto:privacy@yourdomain.com" style={{ color: 'var(--accent)' }}>privacy@yourdomain.com</a></p>
        </section>

        <hr style={{ borderColor: 'var(--line)', margin: '2rem 0' }} />
        <p style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
          <Link href="/" className={styles.secondary}>← Back to Family Atlas</Link>
        </p>
      </main>
    </div>
  );
}