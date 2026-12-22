import type { AtlasEdge } from './atlas';

export type Point = { x: number; y: number };
export const scene = { width: 1580, height: 850 };
export const cardSize = { width: 170, height: 62 };

// Fixed positions for the fictional demo. Each canonical person ID appears once.
export const oakPeople: Record<string, Point> = {
  nora: { x: 260, y: 174 }, leo: { x: 480, y: 174 },
  arjun: { x: 370, y: 326 }, elena: { x: 680, y: 326 }, julian: { x: 900, y: 326 }, rowan: { x: 1170, y: 326 },
  mira: { x: 680, y: 480 }, alex: { x: 900, y: 480 }, sam: { x: 1250, y: 480 },
  noah: { x: 680, y: 635 }, ada: { x: 900, y: 635 }, ivy: { x: 1250, y: 635 },
};
export const branchLabels = [
  { name: 'Hart family', x: 370, y: 105 },
  { name: 'Wren family', x: 790, y: 250 },
  { name: 'Reed family', x: 1170, y: 250 },
];
export const oakHome = { x: 790, y: 480 };

export function familyLines(edges: readonly AtlasEdge[], points: Record<string, Point>) {
  const couples = [];
  const spouses = new Map<string, Point>();
  const parents = new Map<string, Set<string>>();
  const pairKey = (a: string, b: string) => JSON.stringify([a, b].sort());

  for (const { from, to, forward } of edges) {
    const a = points[from];
    const b = points[to];
    if (!a || !b || from === to) continue;
    if (forward === 'partner') {
      const key = pairKey(from, to);
      if (!spouses.has(key)) {
        const center = { x: (a.x + b.x) / 2, y: a.y };
        spouses.set(key, center);
        couples.push({ key, from, to, a, b, center });
      }
    } else if (forward === 'parent' || forward === 'child') {
      const [parent, child] = forward === 'parent' ? [to, from] : [from, to];
      const ids = parents.get(child) ?? new Set<string>();
      ids.add(parent);
      parents.set(child, ids);
    }
    // Siblings sharing a recorded parent are already joined through that parent's branch.
  }

  const starts = new Map<string, { origin: Point; children: Point[] }>();
  for (const [child, ids] of parents) {
    const [first, second] = ids;
    const pair = ids.size === 2 ? pairKey(first, second) : undefined;
    const center = pair ? spouses.get(pair) : undefined;
    const origins = center && pair ? [{ key: pair, origin: center }]
      : Array.from(ids, (id) => ({ key: id, origin: { x: points[id].x, y: points[id].y + cardSize.height / 2 } }));
    for (const { key, origin } of origins) {
      const end = { x: points[child].x, y: points[child].y - cardSize.height / 2 };
      const start = starts.get(key);
      if (start) start.children.push(end);
      else starts.set(key, { origin, children: [end] });
    }
  }

  const branches = Array.from(starts, ([key, { origin, children }]) => {
    const middle = (origin.y + Math.min(...children.map(({ y }) => y))) / 2;
    const route = children.map(({ x, y }) => {
      const side = Math.sign(x - origin.x);
      const bend = Math.min(24, Math.abs(x - origin.x) / 2, Math.abs(y - middle) / 2);
      return side === 0 ? `M${origin.x},${origin.y} V${y}`
        : `M${origin.x},${origin.y} V${middle - bend} Q${origin.x},${middle} ${origin.x + side * bend},${middle} H${x - side * bend} Q${x},${middle} ${x},${middle + bend} V${y}`;
    }).join(' ');
    return { key, d: route };
  });
  return { couples, branches };
}
