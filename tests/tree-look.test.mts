import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { extendInk, inkPath, isLook, lookOptions, nearness, screenDistance, treeLookKey } from '../lib/tree-look.ts';

test('the looks are ordered with the untouched treatment first', () => {
  assert.deepEqual(lookOptions.map((option) => option.id), ['paper', 'depth', 'ink', 'spotlight', 'lineage', 'living']);
  assert.equal(lookOptions[0].id, 'paper', 'the default must be what the page already looked like');
  const lines = new Set(lookOptions.map((option) => option.line));
  assert.equal(lines.size, lookOptions.length, 'two looks describe themselves identically');
  for (const option of lookOptions) assert.ok(option.label.length > 2 && option.line.length > 20);
  for (const junk of [undefined, null, '', 'Paper', 'blur ', 'glassmorphism']) assert.equal(isLook(junk), false);
  assert.equal(isLook('ink'), true);
  assert.equal(treeLookKey, 'atlas-tree-look');
});

test('distance is measured on screen, so zoom changes it', () => {
  const point = { x: 680, y: 480 };
  const camera = { x: 900, y: 480, zoom: 1 };
  assert.equal(screenDistance(point, camera), 220);
  assert.equal(screenDistance(point, { ...camera, zoom: 2 }), 440, 'zooming in must push the same person further away');
  assert.equal(screenDistance(point, { ...camera, zoom: 0.5 }), 110);
  assert.equal(screenDistance(point, { x: point.x, y: point.y, zoom: 1 }), 0);
});

test('nearness buckets have no gaps or overlaps', () => {
  assert.equal(nearness(0), 'here');
  assert.equal(nearness(130), 'here');
  assert.equal(nearness(131), 'near');
  assert.equal(nearness(340), 'near');
  assert.equal(nearness(341), 'far');
  assert.equal(nearness(Number.POSITIVE_INFINITY), 'far');
});

test('ink only exists once there is a route to draw', () => {
  assert.equal(inkPath([], 0), '');
  assert.equal(inkPath([{ x: 1, y: 2 }], 0), '', 'one stop is a dot, not a trail');
  assert.equal(inkPath([{ x: 1, y: 2 }, { x: 3, y: 4 }], 0), '', 'reaching stop zero draws nothing yet');
});

test('the ink path starts where the visitor did and ends where they are', () => {
  const route = [{ x: 680, y: 480 }, { x: 900, y: 480 }, { x: 1250, y: 480 }, { x: 1250, y: 635 }];
  const partial = inkPath(route, 1);
  const whole = inkPath(route, 3);
  assert.ok(partial.startsWith('M680,480'), partial);
  assert.ok(partial.endsWith('900,480'), `stop 1 should end at stop 1, got ${partial}`);
  assert.ok(whole.length > partial.length, 'more steps must draw more ink');
  assert.ok(whole.endsWith('1250,635'), whole);
  // The index is clamped rather than throwing: a stale stop index must not blank the canvas.
  assert.equal(inkPath(route, 99), whole);
  assert.equal(inkPath(route, -4), '');
  assert.doesNotMatch(whole, /NaN|undefined|Infinity/, 'a NaN in a path attribute makes the whole path vanish');
  assert.match(whole, /^M[\d., Q-]+$/);
  // Coordinates stay inside the scene, since the ink is drawn in scene space.
  const numbers = whole.match(/-?\d+(\.\d+)?/g)!.map(Number);
  for (const value of numbers) assert.ok(Math.abs(value) < 10_000, `${value} is off the scene`);
});

test('ink ignores malformed points instead of poisoning the path', () => {
  const broken = [{ x: 10, y: 10 }, { x: Number.NaN, y: 20 }, { x: 60, y: 60 }];
  const d = inkPath(broken, 2);
  assert.doesNotMatch(d, /NaN/);
  assert.ok(d.startsWith('M10,10') && d.endsWith('60,60'), d);
});

test('the ink layer records order, never repeats itself twice in a row, and stays bounded', () => {
  assert.deepEqual(extendInk([], 'mira'), ['mira']);
  assert.deepEqual(extendInk(['mira'], 'mira'), ['mira'], 're-focusing the same person must not stack ink');
  assert.deepEqual(extendInk(['mira'], ''), ['mira'], 'an empty id is not a visit');
  assert.deepEqual(extendInk(['mira', 'alex'], 'sam'), ['mira', 'alex', 'sam']);
  assert.deepEqual(extendInk(['a', 'b', 'a'], 'a'), ['a', 'b', 'a'], 'backtracking is a real journey, not a duplicate');
  const long = extendInk(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], '13');
  assert.equal(long.length, 12, 'an unbounded trail grows the DOM every click');
  assert.deepEqual(long.slice(-2), ['12', '13']);
});
