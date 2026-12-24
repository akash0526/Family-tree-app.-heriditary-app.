/**
 * A single table between database errors, URL status tokens and user-facing copy.
 *
 * The flow is: an RPC raises a SQLSTATE -> the server action maps it to a status token and
 * the page that can explain it -> that page renders one sentence. Those steps used to be
 * implicit and scattered (a chain of `if (error?.code === '23505')` in actions.ts, a switch
 * per page), which is how the shareable-invite failure ended up showing a generic
 * "try again": SQLSTATE 23514 was raised and nothing mapped it.
 *
 * tests/invite-status.test.mts now asserts two things structurally: every token any table
 * can emit has copy on the page it is sent to, and every SQLSTATE raised anywhere in
 * supabase/migrations is either in a table or documented as unreachable.
 */

export type Page = 'connections' | 'invite';
export type Outcome = { status: string; on: Page };

/** Raised by atlas_create_invite / atlas_create_shareable_invite. */
export const createInviteErrors: Record<string, Outcome> = {
  '22023': { status: 'invalid', on: 'connections' },        // name or email rejected, or the address is your own
  '42501': { status: 'email', on: 'connections' },         // the signed-in account has no verified email
  '23505': { status: 'duplicate', on: 'connections' },     // an open invitation already exists for that address
  '54000': { status: 'invite-limit', on: 'connections' },  // openInviteCap reached (atlas_private)
};

/**
 * Raised by atlas_accept_invite. A pair clash belongs on /connections — the relationship is
 * already settled, so the invitation page has nothing left to show.
 */
export const acceptInviteErrors: Record<string, Outcome> = {
  '22023': { status: 'invalid', on: 'invite' },
  '42501': { status: 'email', on: 'invite' },
  '23505': { status: 'already-connected', on: 'connections' },
};

export const failedOutcome: Outcome = { status: 'failed', on: 'connections' };

export function outcomeForError(
  error: { code?: string | null } | null | undefined,
  table: Record<string, Outcome>,
  fallback: Outcome = failedOutcome,
): Outcome {
  return (error?.code && table[error.code]) || fallback;
}

/**
 * `?status=` goes on the page that owns the copy. The fragment is kept last: a status written
 * after `#invite-abc` would land inside the fragment and never reach the server.
 */
export function redirectFor(outcome: Outcome, urls: Record<Page, string>): string {
  const [path, hash] = urls[outcome.on].split('#');
  return `${path}${path.includes('?') ? '&' : '?'}status=${outcome.status}${hash ? `#${hash}` : ''}`;
}

/** `/connections` copy. `rate-limited` comes from lib/rate-limit.ts rather than the database. */
export const connectionsMessages: Record<string, string> = {
  connected: 'Connection confirmed. You both can now see it here.',
  'already-connected': "You're already connected to this person. Your confirmed relationship hasn't changed.",
  removed: 'Connection removed. Neither account can see it any more, and you can invite them again.',
  revoked: 'Invitation revoked. The link no longer works.',
  email: 'Sign in with an account that has a verified email address.',
  duplicate: 'You already have an open invitation for this email. Copy or revoke it below.',
  'invite-limit': 'You have too many open invitations. Revoke one, or wait for them to expire.',
  invalid: 'Check the name and relationship. Use a different email from your own.',
  'rate-limited': 'Too many requests. Please wait a moment.',
  failed: "We couldn't complete that request. Try again.",
};

/** `/invite/[id]` copy. Statuses arrive after an OAuth round trip or a confirm attempt. */
export const inviteMessages: Record<string, string> = {
  failed: 'Sign-in wasn’t completed. Try again with the invited account.',
  unavailable: 'Sign-in isn’t available in this environment right now.',
  'sign-out-failed': 'We couldn’t sign you out. Please try again.',
  invalid: 'Enter a display name, up to 80 characters.',
  email: 'Sign in with an account that has a verified email address, then try again.',
  expired: 'This link is no longer open. It may have been used, revoked or expired — ask for a new one.',
  'confirm-failed': 'We couldn’t confirm this invitation. Please try again.',
};

/** `/account` copy. */
export const accountMessages: Record<string, string> = {
  failed: 'Sign-in couldn’t be completed. Choose a provider to try again.',
  unavailable: 'That sign-in option is not available.',
  'sign-out-failed': 'We couldn’t sign you out. Please try again.',
  deleted: 'Your Atlas data has been deleted. Sign in again to start fresh.',
  'delete-failed': 'We couldn’t delete your data. Nothing was removed — please try again.',
};

/** A search param can repeat (`?status=a&status=b`); the value we set is the first one. */
export function statusMessage(messages: Record<string, string>, status: string | string[] | undefined): string | null {
  const token = Array.isArray(status) ? status[0] : status;
  return (token && messages[token]) || null;
}
