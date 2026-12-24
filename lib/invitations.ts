export const inviteReturnCookie = 'atlas-invite-return';
export const displayNameLimit = 80;
export const emailLimit = 254;

/**
 * Mirrors the `interval '7 days'` defaults in atlas_private. Keep both in step: the
 * privacy page and the /connections copy are derived from these numbers, and the
 * retention sweep deletes rows this many days *after* they expired.
 */
export const inviteExpiryDays = 7;
export const inviteRetentionDays = 7;

/**
 * Cap on simultaneously open invitations per account, enforced in atlas_private
 * (`atlas_create_invite` raises SQLSTATE 54000). The in-process limiter in
 * lib/rate-limit.ts is per instance, so this is the backstop that holds everywhere.
 */
export const openInviteCap = 25;

/**
 * The relation always describes the INVITER'S claim about themselves:
 * `parent` means "I am their parent", never "they are my parent".
 *
 * That single convention is the reason two inversions exist in this app, and both now
 * live here instead of being duplicated inside atlas_connections_home's SQL:
 *   - the recipient needs the mirror term to describe the inviter, and
 *   - the confirmed-connections list is read as "my role towards them".
 */
export const relationshipKinds = ['parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild'] as const;
export type RelationshipKind = typeof relationshipKinds[number];

// Relation labels from INVITER'S perspective (what the inviter claims to be to the recipient)
export const inviterRelationLabels: Record<RelationshipKind, string> = {
  parent: "I'm their parent",
  child: "I'm their child",
  sibling: "I'm their sibling",
  partner: "I'm their partner",
  grandparent: "I'm their grandparent",
  grandchild: "I'm their grandchild",
};

export type InviteDetails = { inviter_name: string; relation: RelationshipKind; is_shareable?: boolean };
export type ConnectionsHome = {
  display_name: string | null;
  pending: { id: string; email: string | null; relation: RelationshipKind; expires_at: string; is_shareable?: boolean }[];
  /**
   * `relation` is always the stored inviter-perspective value; `from_me` says whether the
   * signed-in account was the inviter. Render with `viewerRole` — never `relation` alone.
   */
  connections: { id: string; name: string; relation: RelationshipKind; from_me: boolean; created_at: string }[];
};

export function inviteId(value: unknown) {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
    ? value.toLowerCase() : null;
}

export function invitePath(id: string) { return `/invite/${id}`; }

/**
 * The mirror of a stored relation. `parent` <-> `child`, `grandparent` <-> `grandchild`;
 * `sibling` and `partner` are already symmetric.
 */
export function relationshipOfInviter(kind: RelationshipKind): RelationshipKind {
  switch (kind) {
    case 'parent': return 'child';
    case 'child': return 'parent';
    case 'grandparent': return 'grandchild';
    case 'grandchild': return 'grandparent';
    default: return kind;
  }
}

/**
 * The relation to display next to another account's name, read as "I am their …".
 * Pass `from_me: true` when the viewer sent the invitation (the stored value is already
 * theirs), `false` when they received it.
 */
export function viewerRole(relation: RelationshipKind, fromMe: boolean): RelationshipKind {
  return fromMe ? relation : relationshipOfInviter(relation);
}

export function isDistantRelationship(kind: RelationshipKind) {
  return kind === 'grandparent' || kind === 'grandchild';
}

export function inviteDisplayName(user: { user_metadata: Record<string, unknown> }) {
  const name = user.user_metadata.full_name;
  return typeof name === 'string' ? name.trim().slice(0, displayNameLimit) : '';
}

/**
 * Display names are stored plain and rendered through React, which escapes them; this is
 * defence in depth for the places a name can leave HTML (invite links pasted into chat
 * clients, JSON export, future emails).
 *
 * Deliberately *not* a validator: `atlas_private` enforces the authoritative length and
 * character rules, so the server actions do not re-implement email or name syntax here.
 * Duplicated validation is how the weak `includes('@')` check came to disagree with the
 * database's regex.
 */
export function sanitizeDisplayName(name: string): string {
  return name
    .trim()
    .slice(0, displayNameLimit)
    .replace(/[<>\"'&]/g, '')
    .replace(/\s+/g, ' ');
}
