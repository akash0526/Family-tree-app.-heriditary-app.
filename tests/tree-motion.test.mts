import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  anchorBand, arrivedAt, bandCamera, bandTitle, buildThread, depthFor, depths, flingFrame,
  generationBands, isScrollMode, pushTrail, scrollOptions, stepBand, stepThread, threadLine,
  trailLimit, visibleDepth,
} from '../lib/tree-motion.ts';
import { sampleAtlas } from '../lib/atlas.ts';
import { oakPeople, scene } from '../lib/oak-layout.ts';

const names = new Map(sampleAtlas.people.map((person) => [person.id, person.name]));
const name = (id: string) => names.get(id) ?? id;

test('the five scroll models are the five the picker offers', () => {
  assert.deepEqual(scrollOptions.map((option) => option.id), ['free', 'generations', 'thread', 'inertia', 'peel']);
  // A mode with no copy would render an empty hint line, which is the bug this guards.
  for (const option of scrollOptions) {
    assert.ok(option.label.length > 0 && option.line.length > 0 && option.hint.length > 0 && option.touch.length > 0);
    assert.notEqual(option.line, option.hint, `${option.id} repeats its copy`);
    assert.notEqual(option.id === 'free' ? option.hint : '', option.touch, `${option.id} gives a finger the same words as a mouse`);
  }
  for (const junk of [undefined, null, '', 'drag', 'GENERATIONS', 'inertia ']) assert.equal(isScrollMode(junk), false);
  for (const option of scrollOptions) assert.equal(isScrollMode(option.id), true);
});

test('generations come from the layout rows, oldest first', () => {
  const bands = generationBands();
  // nora/leo · arjun/elena/julian/rowan · mira/alex/sam · noah/ada/ivy
  assert.deepEqual(bands.map(({ ids }) => ids), [
    ['leo', 'nora'],
    ['arjun', 'elena', 'julian', 'rowan'],
    ['alex', 'mira', 'sam'],
    ['ada', 'ivy', 'noah'],
  ]);
  assert.deepEqual(bands.map(({ y }) => y), [174, 326, 480, 635]);
  for (const band of bands) assert.ok(band.y >= 0 && band.y <= scene.height, `${band.id} is off the scene`);
  assert.equal(anchorBand(bands, 'mira'), 2);
  assert.equal(anchorBand(bands, 'nobody'), 0);
});

test('moving a card moves its stop with it', () => {
  // Guards the "group on the layout" decision: a hand-edited position must not need a
  // matching edit somewhere else.
  const bands = generationBands({ a: { x: 100, y: 120 }, b: { x: 300, y: 126 }, c: { x: 200, y: 400 } });
  assert.deepEqual(bands.map(({ ids }) => ids), [['a', 'b'], ['c']]);
});

test('a generation stop never wraps off the end of the family', () => {
  assert.equal(stepBand(2, 1, 4), 3);
  assert.equal(stepBand(3, 1, 4), 3, 'the youngest generation must not loop to the top');
  assert.equal(stepBand(0, -1, 4), 0, 'nor below the oldest');
  assert.equal(stepBand(1, -5, 4), 0);
  assert.equal(stepBand(0, 1, 0), 0, 'no bands, no movement');
});

test('the stop is described relative to the anchor, not to the top of the scene', () => {
  const bands = generationBands();
  const anchor = anchorBand(bands, 'mira');
  assert.equal(bandTitle(anchor, bands.length, anchor).relation, 'Your generation');
  assert.equal(bandTitle(anchor - 1, bands.length, anchor).relation, '1 generation above you');
  assert.equal(bandTitle(anchor - 2, bands.length, anchor).relation, '2 generations above you');
  assert.equal(bandTitle(3, bands.length, anchor).relation, '1 generation below you');
  assert.equal(bandTitle(0, bands.length, anchor).eyebrow, 'Stop 1 of 4');
});

test('a band camera centres the row and stays inside the scene', () => {
  const bands = generationBands();
  const row = bands[1];
  const stop = bandCamera(row, 720);
  const expectedX = row.ids.reduce((total, id) => total + oakPeople[id].x, 0) / row.ids.length;
  assert.equal(stop.x, expectedX);
  assert.equal(stop.y, row.y);
  assert.ok(stop.zoom >= 0.72 && stop.zoom <= 1.15, `zoom ${stop.zoom} outside the readable range`);
  // A narrow phone viewport pulls back rather than cropping the row.
  assert.ok(bandCamera(row, 320).zoom < bandCamera(row, 900).zoom);
});

test('a thread is only built for two different, reachable people', () => {
  assert.equal(buildThread(sampleAtlas, 'mira', 'mira'), null);
  assert.equal(buildThread(sampleAtlas, 'mira', ''), null);
  assert.equal(buildThread(sampleAtlas, 'mira', 'not-a-person'), null);
  const thread = buildThread(sampleAtlas, 'mira', 'ivy');
  assert.deepEqual(thread?.hops.map(({ personId }) => personId), ['mira', 'alex', 'sam', 'ivy']);
  assert.equal(stepThread(0, -1, 4), 0);
  assert.equal(stepThread(3, 1, 4), 3);
  assert.equal(stepThread(1, 1, 4), 2);
});

test('thread copy names people instead of showing ids', () => {
  const thread = buildThread(sampleAtlas, 'mira', 'ivy')!;
  assert.equal(threadLine(thread, 0, name, null, name('alex')), `Start with Mira Wren · scroll to take the first family step`);
  assert.equal(threadLine(thread, 1, name, 'husband', name('sam')), 'Step 1 of 3 · via your husband, toward Sam Reed');
  assert.equal(threadLine(thread, 3, name, 'child', null), 'Arrived at Ivy Reed · through your child from Mira Wren');
  // No relation recorded is still a sentence, not "via your undefined".
  assert.match(threadLine(thread, 2, name, null, name('ivy')), /^Step 2 of 3 · next of kin, toward Ivy Reed$/);
});

test('a fling decays and always comes to rest', () => {
  let velocity = { x: 40, y: -20 };
  let frames = 0;
  const travelled = { x: 0, y: 0 };
  while (velocity.x || velocity.y) {
    const frame = flingFrame(velocity);
    travelled.x += frame.move.x;
    travelled.y += frame.move.y;
    velocity = frame.velocity;
    frames += 1;
    assert.ok(frames < 240, 'a fling must terminate');
  }
  assert.deepEqual(velocity, { x: 0, y: 0 });
  assert.ok(frames > 20 && frames < 160, `coasted for ${frames} frames`);
  // Exponential decay covers a finite distance, so it can never cross the whole scene.
  assert.ok(Math.abs(travelled.x) < 40 / (1 - 0.94), 'total travel must stay inside the decay sum');
  assert.deepEqual(flingFrame({ x: 0.1, y: 0.1 }), { move: { x: 0, y: 0 }, velocity: { x: 0, y: 0 } });
});

test('settling reports who is in reach and admits empty sky', () => {
  assert.equal(arrivedAt(oakPeople.elena), 'elena');
  assert.equal(arrivedAt({ x: oakPeople.elena.x + 40, y: oakPeople.elena.y + 10 }), 'elena');
  // Half-way between two rows: closer than the reach limit, so the nearest still wins.
  assert.equal(arrivedAt({ x: oakPeople.mira.x, y: 560 }), 'noah');
  // Far corner of the scene has no card within reach.
  assert.equal(arrivedAt({ x: 40, y: 820 }), null);
  assert.equal(arrivedAt(oakPeople.mira, 0), null, 'a zero reach cannot claim anyone');
});

test('peeling in reveals more, never less', () => {
  const ladder = [0.6, 0.9, 1.1, 1.6].map(depthFor);
  assert.deepEqual(ladder.map(({ id }) => id), ['canopy', 'branch', 'close', 'intimate']);
  assert.deepEqual(ladder.map(({ reveal }) => reveal), [0, 1, 2, 3]);
  for (const depth of ladder) assert.ok(depth.label && depth.note);
  assert.equal(depths.length, 4);
});

test('the trail remembers, deduplicates, and stays short', () => {
  assert.deepEqual(pushTrail([], 'mira'), ['mira']);
  assert.deepEqual(pushTrail(['alex', 'mira'], 'mira'), ['mira', 'alex'], 'most recent first');
  assert.deepEqual(pushTrail(['alex', 'mira'], 'alex'), ['alex', 'mira'], 'revisiting does not duplicate');
  const long = pushTrail(['a', 'b', 'c', 'd', 'e'], 'f');
  assert.deepEqual(long, ['f', 'a', 'b', 'c', 'd', 'e']);
  assert.equal(pushTrail(long, 'g').length, trailLimit, 'a capped strip cannot push the canvas down');
  assert.deepEqual(pushTrail(['mira'], ''), ['mira'], 'an empty id is ignored');
});

test('depth is measured in family links from the anchor', () => {
  assert.equal(visibleDepth(sampleAtlas, 'mira', ['mira']), 0);
  assert.equal(visibleDepth(sampleAtlas, 'mira', ['mira', 'alex']), 1);
  assert.equal(visibleDepth(sampleAtlas, 'mira', ['mira', 'nora']), 2);
  assert.equal(visibleDepth(sampleAtlas, 'mira', ['mira', 'ivy']), 3);
  assert.equal(visibleDepth(sampleAtlas, 'mira', []), 0);
});
