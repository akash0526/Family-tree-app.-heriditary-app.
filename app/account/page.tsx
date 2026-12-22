import Link from 'next/link';
import type { Metadata } from 'next';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import { signOut } from './actions';
import ProviderButtons from './provider-buttons';
import styles from '../atlas/atlas.module.css';
import account from './account.module.css';

export const metadata: Metadata = { title: 'Your account · Family Atlas', robots: { index: false } };

function statusMessage(status: string | string[] | undefined) {
  switch (status) {
    case 'failed': return 'Sign-in couldn’t be completed. Choose a provider to try again.';
    case 'unavailable': return 'That sign-in option is not available.';
    case 'sign-out-failed': return 'We couldn’t sign you out. Please try again.';
    default: return null;
  }
}

export default async function AccountPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const settings = getAuthSettings();
  const auth = settings && await accountAuthClient(settings, 'read');
  const userResult = auth ? await auth.auth.getUser() : null;
  const user = userResult?.data.user;
  const message = statusMessage((await searchParams).status);
  const providerIdentity = user?.identities?.find(({ provider }) => provider === 'google' || provider === 'facebook');
  const name = providerIdentity?.identity_data?.full_name ?? user?.user_metadata.full_name;
  const displayName = typeof name === 'string' ? name.trim().slice(0, 120) : '';

  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
        <Link className={styles.secondary} href="/">Back to the atlas</Link>
      </div></header>
      <main className={account.main}>
        <section className={`${styles.panel} ${account.card}`} aria-labelledby="account-title">
          <p className={styles.eyebrow}><span /> {user ? 'Your account' : 'Get started'}</p>
          <h1 id="account-title">{user ? (displayName ? `Welcome, ${displayName}` : 'You’re signed in') : 'Sign in to Family Atlas'}</h1>
          {message && <p className={account.notice} role="alert">{message}</p>}
          {user ? <>
            {user.email && <p className={account.copy}>Signed in as <strong>{user.email}</strong></p>}
            <p className={account.copy}>Invite one relative to start building real connections. These stay separate from the Atlas demo.</p>
            <div className={account.actions}>
              <Link href="/connections" className={styles.secondary}>Invite a relative or view your connections</Link>
              <form action={signOut}><button type="submit" className={styles.secondary}>Sign out</button></form>
            </div>
          </> : <>
            <p className={account.copy}>Use an account you already have. We don’t import contacts or friends, post to your accounts, or assume who’s related to you.</p>
            {settings ? <ProviderButtons providers={settings.providers} />
              : <p className={account.notice}>Social sign-in isn’t configured in this preview. You can still explore the sample trees.</p>}
            <p className={account.note}>Signing in is private. It doesn’t display your social profile on the Atlas.</p>
          </>}
        </section>
      </main>
    </div>
  );
}
