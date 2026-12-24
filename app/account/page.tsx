import Link from 'next/link';
import type { Metadata } from 'next';
import { accountAuthClient } from '../../lib/auth/server';
import { accountMessages, statusMessage } from '../../lib/invite-status';
import { getAuthSettings } from '../../lib/auth/settings';
import { deleteAccount, signOut } from './actions';
import ProviderButtons from './provider-buttons';
import ConfirmForm from '../confirm-form';
import styles from '../atlas/atlas.module.css';
import account from './account.module.css';

export const metadata: Metadata = { title: 'Your account · Family Atlas', robots: { index: false } };

/** Sign-in state comes from request cookies; a build-time render would freeze the logged-out view. */
export const dynamic = 'force-dynamic';

export default async function AccountPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const settings = getAuthSettings();
  const auth = settings && await accountAuthClient(settings, 'read');
  const userResult = auth ? await auth.auth.getUser() : null;
  const user = userResult?.data.user;
  const message = statusMessage(accountMessages, (await searchParams).status);
  const providerIdentity = user?.identities?.find(({ provider }) => provider === 'google' || provider === 'facebook');
  const rawName = providerIdentity?.identity_data?.full_name ?? user?.user_metadata.full_name;
  // Provider names are unbounded user data; the heading must not overflow with a 4 KB value.
  const name = typeof rawName === 'string' ? rawName.trim().slice(0, 120) : '';

  return (
    <div className={styles.atlas}>
      <header className={styles.bar}><div className={styles.barInner}>
        <Link className={styles.brand} href="/">Family Atlas</Link>
        <Link className={styles.secondary} href="/">Back to the atlas</Link>
      </div></header>
      <main className={account.main}>
        <section className={`${styles.panel} ${account.card}`} aria-labelledby="account-title">
          <p className={styles.eyebrow}><span /> {user ? 'Your account' : 'Get started'}</p>
          <h1 id="account-title">{user ? (name ? `Welcome, ${name}` : 'You’re signed in') : 'Sign in to Family Atlas'}</h1>
          {message && <p className={account.notice} role="status">{message}</p>}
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

        {user && <section className={`${styles.panel} ${account.card}`} aria-labelledby="data-title">
          <p className={styles.eyebrow}><span /> Your data</p>
          <h2 id="data-title">Export or delete</h2>
          <p className={account.copy}>
            Export downloads your display name, confirmed connections and invitation records as JSON.
          </p>
          <div className={account.actions}>
            <Link href="/api/user/export?download=1" className={styles.secondary} prefetch={false}>Download my data</Link>
            <ConfirmForm action={deleteAccount} idleLabel="Delete my Atlas data" confirmLabel="Yes, delete everything"
              note="Deletion is permanent and removes your connections for both accounts. Your Google or Facebook sign-in record is handled by support.">
              <input type="hidden" name="confirm" value="delete" />
            </ConfirmForm>
          </div>
          <p className={account.note}>
            Atlas never holds a service-role key, so it can delete every row it stores but cannot remove
            the upstream sign-in identity. <Link href="/privacy" className={styles.secondary}>Read the privacy policy</Link>.
          </p>
        </section>}
      </main>
    </div>
  );
}
