import type { Point } from './oak-layout.ts';

/**
 * Visual treatments for the canvas. These are deliberately orthogonal to `lib/tree-motion.ts`:
 * a movement model decides what a gesture does, a look decides what the tree *looks like while
 * you are doing it*. Every combination has to work, so neither layer may assume the other.
 */
export type Look = 'paper' | 'depth' | 'ink' | 'spotlight' | 'lineage' | 'living';

export type LookOption = { id: Look; label: string; line: string };

export const lookOptions: readonly LookOption[] = [
  { id: 'paper', label: 'Paper', line: 'The current treatment — flat, print-like, nothing moving on its own.' },
  { id: 'depth', label: 'Depth of field', line: 'People you are not looking at soften, the way a photograph does.' },
  { id: 'ink', label: 'Ink trail', line: 'The route you have taken is drawn in ink behind you, and it stays.' },
  { id: 'spotlight', label: 'Spotlight', line: 'A pool of light follows the person you are with; the rest of the canopy recedes.' },
  { id: 'lineage', label: 'Bloodline', line: 'The line that connects them to you stays lit; everyone you are not related to here fades back.' },
  { id: 'living', label: 'Living type', line: 'Panels and labels ease into place as you scroll, using the browser’s own scroll timeline.' },
];

export const treeLookKey = 'atlas-tree-look';

export function isLook(value: unknown): value is Look {
  return typeof value === 'string' && lookOptions.some((option) => option.id === value);
}

/**
 * How far a card is from the centre of the view, in *screen* pixels — camera distance divided
 * by nothing, zoom multiplied, because blur that ignores zoom reads as a bug the moment the
 * visitor pulls back to the canopy.
 */
export function screenDistance(point: Point, camera: Point & { zoom: number }): number {
  return Math.hypot((point.x - camera.x) * camera.zoom, (point.y - camera.y) * camera.zoom);
}

export type Nearness = 'here' | 'near' | 'far';

/** Buckets, not a continuous value: 12 cards re-rendering every frame with inline blur would be wasteful, and the transition between buckets is what a CSS transition can animate. */
export const nearHere = 130;
export const nearNear = 340;

export function nearness(distance: number): Nearness {
  if (distance <= nearHere) return 'here';
  if (distance <= nearNear) return 'near';
  return 'far';
}

/**
 * The travelled part of a route, as an SVG path. `upto` is the index of the last stop the
 * visitor has reached, so the ink grows as they scroll instead of telegraphing the answer.
 *
 * Curves, not straight lines: family links in this scene are orthogonal-ish, and a rigid
 * polyline over them reads as an overlay rather than as part of the drawing.
 */
export function inkPath(points: readonly Point[], upto: number): string {
  const reach = Math.min(Math.max(0, upto), Math.max(0, points.length - 1));
  const drawn = points.slice(0, reach + 1).filter((point) =>
    Number.isFinite(point.x) && Number.isFinite(point.y));
  if (drawn.length < 2) return '';
  const [first, ...rest] = drawn;
  let d = `M${round(first.x)},${round(first.y)}`;
  let previous = first;
  for (const point of rest) {
    const mx = (previous.x + point.x) / 2;
    const my = (previous.y + point.y) / 2;
    // A shallow quadratic through the midpoint of each pair keeps corners soft without
    // overshooting the cards the way a full spline does.
    d += ` Q${round(previous.x)},${round(previous.y)} ${round(mx)},${round(my)}`;
    d += ` Q${round(point.x)},${round(point.y)} ${round(point.x)},${round(point.y)}`;
    previous = point;
  }
  return d;
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * The ids a route contributes to the permanent ink layer. Kept as ids rather than points so
 * the trail survives the visitor switching between a thread, a finder result and a plain click.
 */
export function extendInk(trail: readonly string[], id: string, limit = 12): string[] {
  if (!id) return [...trail];
  if (trail.at(-1) === id) return [...trail];
  return [...trail, id].slice(-limit);
}
