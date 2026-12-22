import { cardSize, oakPeople, scene } from './oak-layout.ts';
import type { Point } from './oak-layout.ts';

export const invitationKinds = ['parent', 'child', 'grandparent', 'grandchild'] as const;
export type InvitationKind = typeof invitationKinds[number];
export type DemoInvitation = {
  anchor: string;
  kind: InvitationKind;
  via: string;
  name: string;
  status: 'pending' | 'confirmed';
};

export function isDistant(kind: InvitationKind) {
  return kind === 'grandparent' || kind === 'grandchild';
}

export function invitationKey(anchor: string, kind: InvitationKind) {
  return `${anchor}:${kind}`;
}

// Find room for the one invitation marker currently being explored. The open slot
// is not a person node and must not displace any recorded relatives.
export function invitationPoint(anchor: Point, kind: InvitationKind): Point {
  const direction = kind === 'parent' || kind === 'grandparent' ? -1 : 1;
  const xOffsets = [0, -190, 190, -380, 380, -570, 570];
  const yOffsets = isDistant(kind) ? [220, 292, 128] : [77, 108, 178, 247];
  for (const offset of yOffsets) {
    for (const dx of xOffsets) {
      const point = { x: anchor.x + dx, y: anchor.y + offset * direction };
      if (point.x < 110 || point.x > scene.width - 110 || point.y < 56 || point.y > scene.height - 56) continue;
      if (Object.values(oakPeople).every((person) => Math.abs(person.x - point.x) >= cardSize.width + 12 || Math.abs(person.y - point.y) >= cardSize.height + 12)) return point;
    }
  }
  // The top and bottom margins are reserved for invitation markers in this demo layout.
  return { x: anchor.x, y: direction === -1 ? 57 : scene.height - 58 };
}
