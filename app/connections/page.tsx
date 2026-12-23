import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import { displayNameLimit, inviteDisplayName, inviteId, invitePath, isDistantRelationship } from '../../lib/invitations';
import type { ConnectionsHome } from '../../lib/invitations';
import { createShareableInvite, revokeInvite } from './actions';
import CopyLink from './copy-link';
import RelationshipPicker from './relationship-picker';
import { RelationshipLanguage, RelationshipText } from '../relationship-language';
import styles from '../atlas/atlas.module.css';
import flow from './connections.module.css';

export const metadata: Metadata = { title: 'Family connections · Family Atlas', robots: { index: false } };

function statusMessage(status: string | string[] | undefined) {
  switch (status) {
    case 'connected': return 'Connection confirmed. You both can now see it here.';
    case 'already-connected': return "You're already connected to this person. Your confirmed relationship hasn't changed.";
    case 'revoked': return 'Invitation revoked. The link no longer works.';
    case 'email': return 'Sign in with an account that has a verified email address.';
    case 'duplicate': return 'You already have an open invitation for this email. Copy or revoke it below.';
    case 'invalid': return 'Check the name and relationship. Use a different email from your own.';
    case 'rate-limited': return 'Too many requests. Please wait a moment.';
    case 'failed': return "We couldn't complete that request. Try again.";
    default: return null;
  }
}

const formatDate = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

export default async function ConnectionsPage({ searchParams }: {
  searchParams: Promise<{ status?: string | string[]; issued?: string | string[] }>;
}) {
  const settings = getAuthSettings();
  if (!settings) redirect('/account');
  const auth = await accountAuthClient(settings, 'read');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect('/account');
  const { data, error } = await auth.rpc('atlas_connections_home');
  const home = data as ConnectionsHome | null;
  const query = await searchParams;
  const message = statusMessage(query.status);
  const issued = inviteId(query.issued);

  return <div className={styles.atlas}>
    <header className={styles.bar}><div className={styles.barInner}>
      <Link className={styles.brand} href="/">Family Atlas</Link>
      <Link className={styles.secondary} href="/account">Your account</Link>
    </div></header>
    <main className={flow.main}>
      <section className={`${styles.panel} ${flow.card}`} aria-labelledby="connections-title">
        <p className={styles.eyebrow}><span /> Private connections</p>
        <h1 id="connections-title">Invite a relative</h1>
        <p className={flow.copy}>Create a link, then share it in a private message. Your relative signs in and confirms the relationship.</p>
        {message && <p className={flow.notice} role="status">{message}</p>}
        <div className={flow.actionRow}><RelationshipLanguage /></div>
        {error || !home ? <p className={flow.notice} role="alert">Connections are unavailable right now.</p> : <form className={flow.form} action={createShareableInvite}>
          <label>Your display name<input name="display-name" maxLength={displayNameLimit} required defaultValue={home.display_name ?? inviteDisplayName(user)} /></label>
          <RelationshipPicker />
          <button type="submit" className={styles.primary}>Create shareable link</button>
        </form>}
      </section>
      {home && <>
        <section className={`${styles.panel} ${flow.card}`} aria-labelledby="pending-title">
          <h2 id="pending-title">Open invitations</h2>
          <p className={flow.copy}>Links expire in seven days. Shareable links work for anyone with a verified email.</p>
          {home.pending.length ? <ul className={flow.list} role="list">{home.pending.map((invite) => <li className={flow.item} key={invite.id} id={`invite-${invite.id}`}>
            {invite.id === issued && <p className={flow.small} role="status">Invite ready to share.</p>}
            <div className={flow.itemHeader}>
              <div>
                {invite.is_shareable ? (
                  <><strong>Shareable link</strong><p className={flow.small}><RelationshipText term={invite.relation} /> · Expires {formatDate.format(new Date(invite.expires_at))}</p></>
                ) : (
                  <><strong>{invite.email}</strong><p className={flow.small}><RelationshipText term={invite.relation} /> · Expires {formatDate.format(new Date(invite.expires_at))}</p></>
                )}
              </div>
              <form action={revokeInvite}>
                <input type="hidden" name="invitation" value={invite.id} />
                <button type="submit" className={styles.secondary}>Revoke link</button>
              </form>
            </div>
            <CopyLink url={new URL(invitePath(invite.id), settings.callbackUrl).href} />
          </li>)}</ul> : <p className={flow.copy}>No open invitations.</p>}
        </section>
        <section className={`${styles.panel} ${flow.card}`} aria-labelledby="confirmed-title">
          <h2 id="confirmed-title">Confirmed connections</h2>
          {home.connections.length ? <ul className={flow.list} role="list">{home.connections.map((connection) => <li className={flow.item} key={connection.id}>
            <strong>{connection.name}</strong><p className={flow.small}><RelationshipText term={connection.relation} /></p>
            {isDistantRelationship(connection.relation) && <p className={flow.small}>Confirmed between you two. No links were added for the generation in between.</p>}
          </li>)}</ul> : <p className={flow.copy}>No confirmed connections yet. Once a relative accepts, you&apos;ll both see the relationship here.</p>}
        </section>
      </>}
    </main>
  </div>;
}