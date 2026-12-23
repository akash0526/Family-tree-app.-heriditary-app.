'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { accountAuthClient } from '../../lib/auth/server';
import { getAuthSettings } from '../../lib/auth/settings';
import { displayNameLimit, inviteId, invitePath, relationshipKinds, sanitizeDisplayName } from '../../lib/invitations';

// Simple in-memory rate limiter (resets on server restart)
const inviteAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = inviteAttempts.get(ip);
  if (!record || now > record.resetAt) {
    inviteAttempts.set(ip, { count: 1, resetAt: now + 60_000 }); // 1 per minute
    return true;
  }
  if (record.count >= 5) return false; // max 5 per minute
  record.count++;
  return true;
}

async function requireUser() {
  const settings = getAuthSettings();
  if (!settings) redirect('/account');
  const auth = await accountAuthClient(settings, 'write');
  const { data: { user } } = await auth.auth.getUser();
  if (!user) redirect('/account');
  return auth;
}

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

export async function createInvite(form: FormData) {
  // Rate limiting by IP
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!checkRateLimit(ip)) {
    redirect('/connections?status=rate-limited');
  }

  const auth = await requireUser();
  const name = sanitizeDisplayName(field(form, 'display-name'));
  const email = field(form, 'recipient-email').toLowerCase();
  const relation = relationshipKinds.find((kind) => kind === form.get('relation'));

  if (!name || name.length > displayNameLimit || !email || email.length > 254 || !relation) {
    redirect('/connections?status=invalid');
  }
  if (!email.includes('@') || !email.includes('.')) {
    redirect('/connections?status=invalid');
  }

  const { data, error } = await auth.rpc('atlas_create_invite', { p_email: email, p_relation: relation, p_name: name });
  if (error?.code === '23505') redirect('/connections?status=duplicate');
  if (error?.code === '22023') redirect('/connections?status=invalid');
  if (error?.code === '42501') redirect('/connections?status=email');
  const id = inviteId(data);
  if (error || !id) redirect('/connections?status=failed');
  redirect(`/connections?issued=${id}#invite-${id}`);
}

export async function createShareableInvite(form: FormData) {
  // Rate limiting by IP
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!checkRateLimit(ip)) {
    redirect('/connections?status=rate-limited');
  }

  const auth = await requireUser();
  const name = sanitizeDisplayName(field(form, 'display-name'));
  const relation = relationshipKinds.find((kind) => kind === form.get('relation'));

  if (!name || name.length > displayNameLimit || !relation) {
    redirect('/connections?status=invalid');
  }

  const { data, error } = await auth.rpc('atlas_create_shareable_invite', { p_relation: relation, p_name: name });
  if (error?.code === '22023') redirect('/connections?status=invalid');
  if (error?.code === '42501') redirect('/connections?status=email');
  const id = inviteId(data);
  if (error || !id) redirect('/connections?status=failed');
  redirect(`/connections?issued=${id}#invite-${id}`);
}

export async function revokeInvite(form: FormData) {
  const auth = await requireUser();
  const id = inviteId(form.get('invitation'));
  if (!id) redirect('/connections?status=failed');
  const { data, error } = await auth.rpc('atlas_revoke_invite', { p_id: id });
  redirect(error || !data ? '/connections?status=failed' : '/connections?status=revoked');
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
  const name = sanitizeDisplayName(field(form, 'display-name'));
  if (!name || name.length > displayNameLimit) redirect(`${destination}?status=invalid`);
  const { data, error } = await auth.rpc('atlas_accept_invite', { p_id: id, p_name: name });
  if (error?.code === '23505') redirect('/connections?status=already-connected');
  if (error) redirect(`${destination}?status=confirm-failed`);
  if (!data) redirect(destination);
  redirect('/connections?status=connected');
}
