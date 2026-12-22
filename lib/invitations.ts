export const inviteReturnCookie = 'atlas-invite-return';
export const displayNameLimit = 80;
export const relationshipKinds = ['parent', 'child', 'sibling', 'partner', 'grandparent', 'grandchild'] as const;
export type RelationshipKind = typeof relationshipKinds[number];

export type InviteDetails = { inviter_name: string; relation: RelationshipKind };
export type ConnectionsHome = {
  display_name: string | null;
  pending: { id: string; email: string; relation: RelationshipKind; expires_at: string }[];
  connections: { id: string; name: string; relation: RelationshipKind }[];
};

export function inviteId(value: unknown) {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
    ? value.toLowerCase() : null;
}

export function invitePath(id: string) { return `/invite/${id}`; }

export function relationshipOfInviter(kind: RelationshipKind): RelationshipKind {
  switch (kind) {
    case 'parent': return 'child';
    case 'child': return 'parent';
    case 'grandparent': return 'grandchild';
    case 'grandchild': return 'grandparent';
    default: return kind;
  }
}

export function isDistantRelationship(kind: RelationshipKind) {
  return kind === 'grandparent' || kind === 'grandchild';
}

export function inviteDisplayName(user: { user_metadata: Record<string, unknown> }) {
  const name = user.user_metadata.full_name;
  return typeof name === 'string' ? name.trim().slice(0, displayNameLimit) : '';
}
