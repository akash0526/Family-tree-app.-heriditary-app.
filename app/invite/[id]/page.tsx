import Link from 'next/link';
import type { Metadata } from 'next';
import { accountAuthClient } from '../../../lib/auth/server';
import { getAuthSettings } from '../../../lib/auth/settings';
import { displayNameLimit, inviteDisplayName, inviteExpiryDays, inviteId, isDistantRelationship, viewerRole } from '../../../lib/invitations';
import type { InviteDetails } from '../../../lib/invitations';
import { inviteMessages, statusMessage } from '../../../lib/invite-status';
import { signOut } from '../../account/actions';
import ProviderButtons from '../../account/provider-buttons';
import { RelationshipLanguage, RelationshipText } from '../../relationship-language';
import styles from '../../atlas/atlas.module.css';
import { acceptInvite } from '../../connections/actions';
import flow from '../../connections/connections.module.css';

export const metadata: Metadata = { title: 'Private invitation · Family Atlas', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** Invitation links are capabilities; never serve a cached copy of one to another visitor. */
export const dynamic = 'force-dynamic';

export default async function InvitationPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
}) {
  const id = inviteId((await params).id);
  const settings = getAuthSettings();
  const auth = id && settings ? await accountAuthClient(settings, 'read') : null;
  const user = auth ? (await auth.auth.getUser()).data.user : null;
  const result = auth && user ? await auth.rpc('atlas_read_invite', { p_id: id }) : null;
  const invite = result?.data as InviteDetails | null | undefined;
  const status = statusMessage(inviteMessages, (await searchParams).status);
  const isShareable = invite?.is_shareable;

  return <div className={styles.atlas}>
    <header className={styles.bar}><div className={styles.barInner}>
      <Link className={styles.brand} href="/">Family Atlas</Link>
      <Link className={styles.secondary} href="/account">Your account</Link>
    </div></header>
    <main className={flow.main}>
      <section className={`${styles.panel} ${flow.card}`} aria-labelledby="invite-title">
        <p className={styles.eyebrow}><span /> Private invitation</p>
        <h1 id="invite-title">{invite ? 'Confirm your connection' : 'Open a family invitation'}</h1>
        {status && <p className={flow.notice} role="alert">{status}</p>}
        {!id ? <p className={flow.notice}>This invitation link isn’t valid.</p>
          : !settings ? <p className={flow.notice}>Invitations aren’t configured in this environment.</p>
          : !user ? <>
            {isShareable ? (
              <p className={flow.copy}>Sign in with any verified email address. The invitation details are private until you sign in.</p>
            ) : (
              <p className={flow.copy}>Sign in with the email address this link was sent to. The invitation details are private until you sign in.</p>
            )}
            <ProviderButtons invitation={id} providers={settings.providers} />
          </> : result?.error ? <p className={flow.notice} role="alert">We couldn’t load invitations right now.</p>
            : invite ? <>
              <div className={flow.actionRow}><RelationshipLanguage /></div>
              {/*
                `relation` is stored from the inviter's point of view ("I'm their parent"),
                which is exactly what "their relationship to you" needs. The recipient's own
                role is the mirror, shown underneath via viewerRole(…, false).
              */}
              <p className={flow.nameTag}>
                <strong>{invite.inviter_name}</strong> invited you to confirm this relationship.<br />
                Their relationship to you: <strong><RelationshipText term={invite.relation} /></strong><br />
                You are their: <strong><RelationshipText term={viewerRole(invite.relation, false)} /></strong>
              </p>
              <p className={flow.copy}>If that’s right, confirm below. Your display name and the relationship will be visible to the person who invited you.</p>
              {isDistantRelationship(invite.relation) && <p className={flow.copy}>This confirms only how you and {invite.inviter_name} are related. It won’t add anyone in between or confirm any other relationships.</p>}
              <form action={acceptInvite} className={flow.form}>
                <input type="hidden" name="invitation" value={id} />
                <label>Your display name<input name="display-name" defaultValue={inviteDisplayName(user)} maxLength={displayNameLimit} required /></label>
                <button type="submit" className={styles.primary}>Confirm connection</button>
              </form>
              <div className={flow.actionRow}><Link href="/connections" className={styles.secondary}>Not now</Link></div>
            </> : <>
              <p className={flow.notice}>This invitation isn’t available to the current account. It may have been used, revoked, expired after {inviteExpiryDays} days, or sent to a different email.</p>
              {user.email && <p className={flow.copy}>Signed in as <strong>{user.email}</strong></p>}
              <div className={flow.actionRow}>
                <form action={signOut}>
                  <input type="hidden" name="invitation" value={id} />
                  <button type="submit" className={styles.secondary}>Use a different account</button>
                </form>
                <Link href="/connections" className={styles.secondary}>My connections</Link>
              </div>
            </>}
      </section>
    </main>
  </div>;
}
