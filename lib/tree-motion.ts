import { findConnection } from './atlas.ts';
import type { AtlasGraph, Hop } from './atlas.ts';
import { cardSize, oakPeople, scene } from './oak-layout.ts';
import type { Point } from './oak-layout.ts';

/**
 * How the visitor travels through the tree.
 *
 * These are deliberately *interaction* models, not themes: each one changes what a scroll
 * gesture means. `free` is the original drag/trackpad behaviour and stays the default, so
 * every existing assertion about panning and zooming still holds.
 */
export type ScrollMode = 'free' | 'generations' | 'thread' | 'inertia' | 'peel';

export type ScrollOption = {
  id: ScrollMode;
  /** Verb-first, because the control is a choice about feel, not about appearance. */
  label: string;
  /** One line in the visitor's own terms. Shown under the picker. */
  line: string;
  /** What the hint under the canvas says once this mode is chosen, for a mouse. */
  hint: string;
  /** The same instruction for a finger: no wheel, and a tap on a stop is the easier gesture. */
  touch: string;
};

export const scrollOptions: readonly ScrollOption[] = [
  { id: 'free', label: 'Drag freely', line: 'The tree stays where you left it. Your hands do the driving.',
    hint: 'Drag to follow branches. Use + and − to zoom.', touch: 'Swipe to follow branches. Pinch or tap + and − to zoom.' },
  { id: 'generations', label: 'Scroll through generations', line: 'One notch of the wheel is one generation. Older above, younger below.',
    hint: 'Scroll, or use ↑ and ↓, to move a whole generation at a time.', touch: 'Swipe up and down, or tap a generation below the tree.' },
  { id: 'thread', label: 'Follow the thread', line: 'Each scroll step walks one real relationship, and tells you which one.',
    hint: 'Scroll, or use ↑ and ↓, to take one family step at a time.', touch: 'Swipe up and down, or tap a stop below the tree.' },
  { id: 'inertia', label: 'Fling and settle', line: 'Push the tree and let go — it drifts, settles, and introduces whoever you landed on.',
    hint: 'Drag and release to let the tree coast. It will tell you who you arrived at.', touch: 'Flick and let go. The tree names whoever it settles on.' },
  { id: 'peel', label: 'Peel in closer', line: 'Scroll to travel inward: a canopy of names, then faces, then the small details.',
    hint: 'Scroll to move in and out. Each level reveals a little more about each person.', touch: 'Pinch, or use + and −, to peel between the levels.' },
];

export const scrollModeKey = 'atlas-tree-scroll';

export function isScrollMode(value: unknown): value is ScrollMode {
  return typeof value === 'string' && scrollOptions.some((option) => option.id === value);
}

/* ------------------------------------------------------------------------- *
 * Generations
 * ------------------------------------------------------------------------- */

export type GenerationBand = { id: string; y: number; ids: string[] };

/**
 * The oak layout places every generation on its own row, so a band is a set of people who
 * share a y. Grouping on the layout rather than hard-coding rows means moving a card in
 * `oakPeople` moves the scroll stop with it.
 */
export function generationBands(people: Record<string, Point> = oakPeople, tolerance = 8): GenerationBand[] {
  const rows: GenerationBand[] = [];
  for (const [id, { y }] of Object.entries(people)) {
    const row = rows.find((band) => Math.abs(band.y - y) <= tolerance);
    if (row) row.ids.push(id);
    else rows.push({ id: `g${Math.round(y)}`, y, ids: [id] });
  }
  return rows.sort((a, b) => a.y - b.y).map((band) => ({ ...band, ids: [...band.ids].sort() }));
}

/** Where the anchor person actually sits, so the rail can say "this is you". */
export function anchorBand(bands: readonly GenerationBand[], anchor: string): number {
  const index = bands.findIndex((band) => band.ids.includes(anchor));
  return index < 0 ? 0 : index;
}

/** Clamped, never wrapping: running off the top of your family should feel like a wall. */
export function stepBand(index: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, index + delta));
}

export function bandTitle(index: number, total: number, anchor: number): { eyebrow: string; relation: string } {
  const away = index - anchor;
  const relation = away === 0 ? 'Your generation' : away < 0 ? `${-away} generation${-away === 1 ? '' : 's'} above you` : `${away} generation${away === 1 ? '' : 's'} below you`;
  return { eyebrow: `Stop ${index + 1} of ${total}`, relation };
}

/**
 * The camera for a band. Older bands sit higher in the scene, so the vertical offset is
 * clamped the same way `bound()` does it in the canvas: never past the top of the scene.
 */
export function bandCamera(band: GenerationBand, width: number): Point & { zoom: number } {
  const ids = band.ids;
  const xs = ids.map((id) => oakPeople[id]?.x ?? scene.width / 2);
  const centre = xs.reduce((total, x) => total + x, 0) / Math.max(1, xs.length);
  // Two cards wide at a generation stop, so a band always reads as a row, not a crowd.
  const zoom = Math.min(1.15, Math.max(0.72, (width * 0.8) / (cardSize.width * Math.max(2.2, xs.length + 0.6))));
  return { x: centre, y: band.y, zoom };
}

/* ------------------------------------------------------------------------- *
 * The thread: one relationship per scroll step
 * ------------------------------------------------------------------------- */

export type Thread = { hops: Hop[]; from: string; to: string };

/** Null when there is no route, or when both ends are the same person. */
export function buildThread(graph: AtlasGraph, from: string, to: string): Thread | null {
  if (!from || !to || from === to) return null;
  const hops = findConnection(graph, from, to);
  return hops && hops.length > 1 ? { hops, from, to } : null;
}

export function stepThread(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return Math.min(length - 1, Math.max(0, index + delta));
}

/**
 * Copy for one stop, in the visitor's terms: names rather than ids, the relation just
 * crossed, and who is coming next. `index` 0 is the starting person.
 */
export function threadLine(thread: Thread, index: number, name: (id: string) => string, relation: string | null, toward: string | null): string {
  const steps = Math.max(1, thread.hops.length - 1);
  const start = name(thread.hops[0]?.personId ?? '');
  if (index === 0) return `Start with ${start} · scroll to take the first family step`;
  if (index >= steps) return `Arrived at ${name(thread.hops[thread.hops.length - 1]?.personId ?? '')} · ${relation ? `through your ${relation}` : 'by family'} from ${start}`;
  return `Step ${index} of ${steps} · ${relation ? `via your ${relation}` : 'next of kin'}${toward ? `, toward ${toward}` : ''}`;
}

/* ------------------------------------------------------------------------- *
 * Fling physics
 * ------------------------------------------------------------------------- */

/** Per-frame velocity multiplier. Tuned by feel: 0.94 coasts for roughly three-quarters of a second. */
export const flingDecay = 0.94;
/** Below this many pixels per frame the drift stops, so a fling can never creep forever. */
export const flingFloor = 0.4;
/** A flick has to be quicker than this to count as one, measured in pixels per frame. */
export const flingMinVelocity = 1.8;

export type Velocity = { x: number; y: number };

/** One frame of a fling. Returns zero velocity once the drift has died. */
export function flingFrame(velocity: Velocity): { move: Velocity; velocity: Velocity } {
  const next = { x: velocity.x * flingDecay, y: velocity.y * flingDecay };
  const stopped = Math.abs(next.x) < flingFloor && Math.abs(next.y) < flingFloor;
  return { move: stopped ? { x: 0, y: 0 } : next, velocity: stopped ? { x: 0, y: 0 } : next };
}

/**
 * Who the visitor has arrived at: the closest placed person to the centre of the view, and
 * only within arm's reach. `null` means they are looking at empty sky, which is an honest
 * answer and should not invent a person.
 */
export function arrivedAt(centre: Point, reach = 210, people: Record<string, Point> = oakPeople): string | null {
  let best: string | null = null;
  let shortest = reach;
  for (const [id, point] of Object.entries(people)) {
    const distance = Math.hypot(point.x - centre.x, point.y - centre.y);
    if (distance < shortest) { shortest = distance; best = id; }
  }
  return best;
}

/* ------------------------------------------------------------------------- *
 * Peeling inward
 * ------------------------------------------------------------------------- */

export type Depth = { id: 'canopy' | 'branch' | 'close' | 'intimate'; label: string; note: string; reveal: number };

/** Ordered outward-in; `from` is the zoom at which the level starts to apply. */
export const depths: readonly Depth[] = [
  { id: 'canopy', label: 'The whole canopy', note: 'Names only — the shape of the family.', reveal: 0 },
  { id: 'branch', label: 'Along the branch', note: 'Names and where each person sits relative to the anchor.', reveal: 1 },
  { id: 'close', label: 'Close enough to read', note: 'Their own words join in.', reveal: 2 },
  { id: 'intimate', label: 'One person', note: 'Birth years and handles — the small facts.', reveal: 3 },
];

export function depthFor(zoom: number): Depth {
  if (zoom < 0.78) return depths[0];
  if (zoom < 1.02) return depths[1];
  if (zoom < 1.32) return depths[2];
  return depths[3];
}

/* ------------------------------------------------------------------------- *
 * Where you have been
 * ------------------------------------------------------------------------- */

export const trailLimit = 6;

/**
 * Most recent first, deduplicated, capped. The cap matters: this is rendered as a strip of
 * chips and an unbounded trail would push the canvas down on a phone.
 */
export function pushTrail(trail: readonly string[], id: string, limit = trailLimit): string[] {
  if (!id) return [...trail];
  return [id, ...trail.filter((known) => known !== id)].slice(0, limit);
}

/**
 * How far the people in view are from the anchor, in family links. Used to tell the visitor
 * how deep they have travelled rather than showing raw coordinates.
 */
export function visibleDepth(graph: AtlasGraph, anchor: string, ids: readonly string[]): number {
  const links = ids.map((id) => {
    if (id === anchor) return 0;
    const route = findConnection(graph, anchor, id);
    // No route is "infinitely far", which the filter below drops, rather than a guessed zero.
    return route ? route.length - 1 : Number.POSITIVE_INFINITY;
  });
  const finite = links.filter((value) => Number.isFinite(value));
  return finite.length ? Math.max(...finite) : 0;
}
