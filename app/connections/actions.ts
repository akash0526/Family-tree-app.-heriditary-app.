'use server';

import { redirect } from 'next/navigation';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import { emailLimit, inviteId, invitePath, relationshipKinds, sanitizeDisplayName } from '../../lib/invitations';
import type { RelationshipKind } from '../../lib/invitations';
import { acceptInviteErrors, createInviteErrors, outcomeForError, redirectFor } from '../../lib/invite-status';
import { createRateLimiter, inviteRateLimit } from '../../lib/rate-limit';

/**
 * Per-account, not per-address: creating an invitation already requires a signed-in user,
 * so the user id is both unspoofable and the correct unit of abuse. The previous limiter
 * keyed on `x-forwarded-for` *before* authentication — a header a client controls unless
 * the ingress rewrites it — and let anonymous traffic grow an unbounded Map.
 *
 * It is still only per process. The authoritative ceiling is `openInviteCap`, enforced in
 * atlas_private, so invitations cannot accumulate across instances either.
 */
const invites = createRateLimiter(inviteRateLimit);

async function requireUser() {
  const settings = getAuthSettings();
  if (!settings) redirect('/account');
  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect('/account');
  return { auth, userId: user.id };
}

/** Create and revoke actions always answer on /connections, so both targets resolve there. */
const connectionsPages = { connections: '/connections', invite: '/connections' } as const;

function guardedName(form: FormData) {
  const value = form.get('display-name');
  return sanitizeDisplayName(typeof value === 'string' ? value : '') || null;
}

function guardedRelation(form: FormData): RelationshipKind | null {
  return relationshipKinds.find((kind) => kind === form.get('relation')) ?? null;
}

function guardedField(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

/**
 * Email syntax is intentionally not validated here. `atlas_create_invite` owns the single
 * authoritative rule (length, shape, not-your-own-address) and raises 22023; the old
 * `includes('@') && includes('.')` check disagreed with that regex and created a second
 * place for the two to drift apart. Only cheap shape limits stay here, so a request that
 * cannot succeed never reaches the database.
 */
export async function createInvite(form: FormData) {
  const { auth, userId } = await requireUser();
  if (!invites.check(userId).allowed) redirect('/connections?status=rate-limited');

  const name = guardedName(form);
  const relation = guardedRelation(form);
  const email = guardedField(form, 'recipient-email').trim().toLowerCase();
  if (!name || !relation || !email || email.length > emailLimit) redirect('/connections?status=invalid');

  const { data, error } = await auth.rpc('atlas_create_invite', { p_email: email, p_relation: relation, p_name: name });
  const id = inviteId(data);
  if (error || !id) redirect(redirectFor(outcomeForError(error, createInviteErrors), connectionsPages));
  redirect(`/connections?issued=${id}#invite-${id}`);
}

export async function createShareableInvite(form: FormData) {
  const { auth, userId } = await requireUser();
  if (!invites.check(userId).allowed) redirect('/connections?status=rate-limited');

  const name = guardedName(form);
  const relation = guardedRelation(form);
  if (!name || !relation) redirect('/connections?status=invalid');

  const { data, error } = await auth.rpc('atlas_create_shareable_invite', { p_relation: relation, p_name: name });
  const id = inviteId(data);
  if (error || !id) redirect(redirectFor(outcomeForError(error, createInviteErrors), connectionsPages));
  redirect(`/connections?issued=${id}#invite-${id}`);
}

/** Revoking a link that is not yours, or not open, returns false rather than raising. */
export async function revokeInvite(form: FormData) {
  const { auth } = await requireUser();
  const id = inviteId(form.get('invitation'));
  if (!id) redirect('/connections?status=invalid');
  const { data, error } = await auth.rpc('atlas_revoke_invite', { p_id: id });
  redirect(error || !data ? '/connections?status=failed' : '/connections?status=revoked');
}

/**
 * Either side of a confirmed pair may dissolve it. Without this, the privacy page's promise
 * to "revoke any connection anytime" had no implementation behind it.
 */
export async function revokeConnection(form: FormData) {
  const { auth } = await requireUser();
  const id = inviteId(form.get('connection'));
  if (!id) redirect('/connections?status=invalid');
  const { data, error } = await auth.rpc('atlas_revoke_connection', { p_id: id });
  redirect(error || !data ? '/connections?status=failed' : '/connections?status=removed');
}

export async function acceptInvite(form: FormData) {
  const id = inviteId(form.get('invitation'));
  if (!id) redirect('/connections');
  const settings = getAuthSettings();
  const destination = invitePath(id);
  if (!settings) redirect(destination);
  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect(destination);

  const name = guardedName(form);
  if (!name) redirect(`${destination}?status=invalid`);
  const { data, error } = await auth.rpc('atlas_accept_invite', { p_id: id, p_name: name });
  if (error) redirect(redirectFor(outcomeForError(error, acceptInviteErrors), { connections: '/connections', invite: destination }));
  // false means the link was not open for this account: used, revoked, expired, or sent to
  // a different address. Say so instead of redrawing the page with no explanation.
  if (!data) redirect(`${destination}?status=expired`);
  redirect('/connections?status=connected');
}
