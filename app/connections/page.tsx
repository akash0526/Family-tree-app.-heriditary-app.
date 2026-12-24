import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import {
  displayNameLimit, emailLimit, inviteDisplayName, inviteExpiryDays, inviteId, invitePath,
  isDistantRelationship, viewerRole,
} from '../../lib/invitations';
import type { ConnectionsHome } from '../../lib/invitations';
import { connectionsMessages, statusMessage } from '../../lib/invite-status';
import { createInvite, createShareableInvite, revokeConnection, revokeInvite } from './actions';
import CopyLink from './copy-link';
import RelationshipPicker from './relationship-picker';
import ConfirmForm from '../confirm-form';
import { RelationshipLanguage, RelationshipText } from '../relationship-language';
import styles from '../atlas/atlas.module.css';
import flow from './connections.module.css';

export const metadata: Metadata = { title: 'Family connections · Family Atlas', robots: { index: false } };

/**
 * Must render per request. `getAuthSettings()` reads server environment values, and a
 * page whose first branch is `redirect('/account')` is otherwise evaluated at build time:
 * with no credentials in the build environment Next prerendered `/connections` into a
 * permanent 307 to `/account`, so deployments that inject secrets at runtime could never
 * reach invitations at all (README "Enable private invitations").
 */
export const dynamic = 'force-dynamic';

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
  const message = statusMessage(connectionsMessages, query.status);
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
        {error || !home ? <p className={flow.notice} role="alert">Connections are unavailable right now.</p> : <>
          <form className={flow.form} action={createShareableInvite}>
            <h2 className={flow.listHeading}>Shareable link</h2>
            <p className={flow.copy}>Anyone you trust can use this link. It stays open to the first account that confirms through it.</p>
            <label>Your display name<input name="display-name" maxLength={displayNameLimit} required defaultValue={home.display_name ?? inviteDisplayName(user)} /></label>
            <RelationshipPicker />
            <button type="submit" className={styles.primary}>Create shareable link</button>
          </form>
          <form className={flow.form} action={createInvite}>
            <h2 className={flow.listHeading}>Link for one email address</h2>
            <p className={flow.copy}>Only an account signed in with this exact email address can open the link. Atlas does not send the email for you.</p>
            <label>Relative’s email<input name="recipient-email" type="email" maxLength={emailLimit} required autoComplete="off" /></label>
            <RelationshipPicker />
            <button type="submit" className={styles.primary}>Create private link</button>
          </form>
        </>}
      </section>
      {home && <>
        <section className={`${styles.panel} ${flow.card}`} aria-labelledby="pending-title">
          <h2 id="pending-title">Open invitations</h2>
          <p className={flow.copy}>Links expire in {inviteExpiryDays} days. A shareable link works for any account with a verified email.</p>
          {home.pending.length ? <ul className={flow.list} role="list">{home.pending.map((invite) => <li className={flow.item} key={invite.id} id={`invite-${invite.id}`}>
            {invite.id === issued && <p className={flow.small} role="status">Invite ready to share.</p>}
            <div className={flow.itemHeader}>
              <div>
                {invite.is_shareable ? (
                  <><strong>Shareable link</strong><p className={flow.small}><RelationshipText term={viewerRole(invite.relation, true)} /> · Expires {formatDate.format(new Date(invite.expires_at))}</p></>
                ) : (
                  <><strong>{invite.email}</strong><p className={flow.small}><RelationshipText term={viewerRole(invite.relation, true)} /> · Expires {formatDate.format(new Date(invite.expires_at))}</p></>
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
            <div className={flow.itemHeader}>
              <div>
                <strong>{connection.name}</strong>
                <p className={flow.small}>
                  {/* `relation` is the stored inviter claim; viewerRole resolves the perspective once, in TypeScript. */}
                  <RelationshipText term={viewerRole(connection.relation, connection.from_me)} />
                  {` · Confirmed ${formatDate.format(new Date(connection.created_at))}`}
                </p>
              </div>
              <ConfirmForm action={revokeConnection} idleLabel="Remove" confirmLabel="Yes, remove"
                note="Removing deletes the link for both accounts. Neither of you will see it, and the relationship would need a new invitation.">
                <input type="hidden" name="connection" value={connection.id} />
              </ConfirmForm>
            </div>
            {isDistantRelationship(connection.relation) && <p className={flow.small}>Confirmed between you two. No links were added for the generation in between.</p>}
          </li>)}</ul> : <p className={flow.copy}>No confirmed connections yet. Once a relative accepts, you&apos;ll both see the relationship here.</p>}
        </section>
        <p className={flow.small}>
          Only the two accounts in a connection can see it. See <Link href="/privacy" className={styles.secondary}>how this data is handled</Link>.
        </p>
      </>}
    </main>
  </div>;
}
