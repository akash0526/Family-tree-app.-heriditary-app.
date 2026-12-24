import type { Metadata } from 'next';
import Link from 'next/link';
import { inviteExpiryDays, inviteRetentionDays, displayNameLimit, openInviteCap } from '../../lib/invitations';
import { socialProviders } from '../../lib/auth/settings';
import styles from '../atlas/atlas.module.css';

export const metadata: Metadata = {
  title: 'Privacy policy · Family Atlas',
  description: 'What Family Atlas stores about you and your relatives, for how long, and how to remove it.',
  robots: { index: true },
};

/**
 * `SUPPORT_EMAIL` is read at request time rather than baked into a prerendered page, so an
 * operator can change the contact address without rebuilding.
 */
export const dynamic = 'force-dynamic';

/**
 * A real revision date. This used to render `new Date()`, which made the document claim it
 * was last updated today on every request — the opposite of what a "last updated" line is
 * for. Update this constant in the same commit as a substantive change to the policy.
 */
const lastUpdated = '24 December 2026';

const providerNames = Object.keys(socialProviders).map((key) => socialProviders[key as keyof typeof socialProviders]);

export default function PrivacyPage() {
  const supportEmail = process.env.SUPPORT_EMAIL?.trim();

  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
        <Link className={styles.secondary} href="/">Back to the atlas</Link>
      </div></header>
      <main style={{ maxWidth: '720px', margin: '0 auto', padding: '2rem 1rem' }}>
        <h1 style={{ marginBottom: '1.5rem', fontSize: '2rem' }}>Privacy policy</h1>
        <p style={{ color: 'var(--muted)', marginBottom: '2rem' }}>Last updated: {lastUpdated}</p>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>What we collect</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li><strong>Sign-in:</strong> your email address and name from {providerNames.join(' or ')}; we never import contacts or friends.</li>
            <li><strong>Display name:</strong> up to {displayNameLimit} characters, shown only to relatives you connect with.</li>
            <li><strong>Connections:</strong> each confirmed relationship between two accounts, and nothing else. There are no trees, photos, dates or notes attached to an account yet.</li>
            <li><strong>Invitations you send:</strong> the email address you type, for a link bound to that one address. Shareable links store no address.</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>How it is used</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>To show each of you the relationship you both confirmed. Nobody else can read it.</li>
            <li>Family Atlas does <strong>not</strong> email, message or notify anyone. It creates a private link and you decide how to pass it on.</li>
            <li>No advertising, no tracking, no analytics, no third-party sharing.</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>How long invitation addresses are kept</h2>
          <p style={{ lineHeight: '1.8' }}>
            An invitation link expires {inviteExpiryDays} days after you create it. The email address is cleared from the
            record the moment the link is used, revoked or expires — including when the intended recipient opens an
            expired link. Cleared records are deleted {inviteRetentionDays} days after their expiry date. The same sweep runs
            automatically whenever anyone creates, confirms or revokes an invitation, and a scheduled retention job
            (documented in the project README) covers accounts that go quiet. Each account can hold at most
            {` ${openInviteCap} `}open invitations.
          </p>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Your rights</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>
              <strong>Access and portability:</strong>{' '}
              <a href="/api/user/export?download=1" style={{ color: 'var(--accent)' }}>download your data</a> as JSON
              while signed in.
            </li>
            <li>
              <strong>Rectification:</strong> your display name is edited on the invitation and connections forms.
            </li>
            <li>
              <strong>Erasure:</strong> <Link href="/account" style={{ color: 'var(--accent)' }}>delete your Atlas data</Link>{' '}
              from your account page. This removes your profile row, every invitation you sent and both sides of each
              connection.
            </li>
            <li>
              <strong>Restriction:</strong> <Link href="/connections" style={{ color: 'var(--accent)' }}>remove a confirmed
              connection</Link> at any time, from either side. The link disappears for both accounts.
            </li>
          </ul>
          <p style={{ lineHeight: '1.8', marginTop: '1rem' }}>
            Deleting your Atlas data does not remove the sign-in record held by {providerNames.join(' or ')}. Atlas never
            receives or stores your password and does not hold a key that can delete an upstream identity, so that step is
            carried out by a person on request.
          </p>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Security</h2>
          <ul style={{ marginLeft: '1.5rem', lineHeight: '1.8' }}>
            <li>Data lives in Supabase (PostgreSQL) in a schema that is not reachable from the public API; every read and write goes through a function that checks who you are.</li>
            <li>Invitation links are unguessable, single-use, time-limited, and never indexed by search engines.</li>
            <li>The application holds no service-role key.</li>
            <li>Sessions use HttpOnly, SameSite=Lax cookies, and HTTPS-only origins outside local development.</li>
          </ul>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>What is not yet covered</h2>
          <p style={{ lineHeight: '1.8' }}>
            This preview is aimed at testers. Family tree content beyond confirmed connections — photos, stories, dates of
            birth and people who do not have accounts yet — is not stored, so it is not covered here. Backups are retained
            until they roll over, which means a restored backup can reintroduce data you deleted; a documented restore and
            re-deletion procedure is listed as a launch requirement.
          </p>
        </section>

        <section style={{ marginBottom: '2rem' }}>
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.25rem' }}>Contact</h2>
          {supportEmail
            ? <p>Questions about this policy or your data: <a href={`mailto:${supportEmail}`} style={{ color: 'var(--accent)' }}>{supportEmail}</a></p>
            : <p style={{ lineHeight: '1.8' }}>
                A contact address has not been published for this deployment yet. If you can see this page, ask the operator
                of this instance for one before requesting anything.
              </p>}
        </section>

        <hr style={{ borderColor: 'var(--line)', margin: '2rem 0' }} />
        <p style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
          <Link href="/" className={styles.secondary}>← Back to Family Atlas</Link>
        </p>
      </main>
    </div>
  );
}
