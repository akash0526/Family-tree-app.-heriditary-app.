import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { sampleAtlas } from '../lib/atlas.ts';
import type { AtlasGraph, AtlasPerson } from '../lib/atlas.ts';
import { deriveKinships, formatKinship, kinshipLabel } from '../lib/kinship.ts';

const person = (id: string, kinshipGender?: AtlasPerson['kinshipGender']): AtlasPerson => ({ id, name: id, initials: 'X', bio: '', kinshipGender });

function addPerson(graph: AtlasGraph, added: AtlasPerson): AtlasGraph {
  return { ...graph, people: [...graph.people, added] };
}

function withYears(alex: number | undefined, sam: number | undefined): AtlasGraph {
  return { ...sampleAtlas, people: sampleAtlas.people.map((entry) => ({ ...entry,
    birthYear: entry.id === 'alex' ? alex : entry.id === 'sam' ? sam : entry.birthYear })) };
}

test('uses a stable key from the viewer perspective and localizes it independently', () => {
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'mira'), [{ key: 'self' }]);
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'julian'), [{ key: 'father' }]);
  assert.equal(kinshipLabel('father', 'ne'), 'बुबा');
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'nora'), [{ key: 'maternal_grandmother' }]);
  assert.equal(kinshipLabel('maternal_grandmother', 'ne'), 'मावली हजुरआमा');
  assert.deepEqual(deriveKinships(sampleAtlas, 'julian', 'mira'), [{ key: 'child' }]);
});

test('derives maternal uncle from recorded ancestry and keeps both names where two supported paths exist', () => {
  const graph = addPerson(sampleAtlas, person('drew', 'male'));
  const onlyMaternal: AtlasGraph = { ...graph, edges: [...graph.edges,
    { treeId: 'hart', from: 'nora', to: 'drew', forward: 'child', reverse: 'parent' },
  ] };
  const maternal = deriveKinships(onlyMaternal, 'mira', 'drew');
  assert.deepEqual(maternal, [{ key: 'maternal_uncle' }]);
  assert.equal(formatKinship(maternal[0], 'ne'), 'मामा');
  const both: AtlasGraph = { ...onlyMaternal, edges: [...onlyMaternal.edges,
    { treeId: 'wren', from: 'julian', to: 'drew', forward: 'sibling', reverse: 'sibling' },
  ] };
  assert.deepEqual(deriveKinships(both, 'mira', 'drew'), [{ key: 'paternal_uncle' }, { key: 'maternal_uncle' }]);
});

test('only selects older or younger with a recorded birth order', () => {
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'sam'), [{ key: 'wifes_sister' }]);
  assert.deepEqual(deriveKinships(withYears(1991, 1991), 'mira', 'sam'), [{ key: 'wifes_sister' }]);
  assert.deepEqual(deriveKinships(withYears(1991, undefined), 'mira', 'sam'), [{ key: 'wifes_sister' }]);
  assert.deepEqual(deriveKinships(withYears(1991, 1988), 'mira', 'sam'), [{ key: 'wifes_elder_sister' }]);
  assert.equal(kinshipLabel('wifes_elder_sister', 'ne'), 'श्रीमतीकी दिदी');
  assert.deepEqual(deriveKinships(withYears(1991, 1994), 'mira', 'sam'), [{ key: 'wifes_younger_sister' }]);
});

test('does not infer marriage, parentage or gender; uncommon routes use translated steps', () => {
  const graph = { ...sampleAtlas, edges: sampleAtlas.edges.map((edge) => ({ ...edge, married: false })) };
  const sam = deriveKinships(graph, 'mira', 'sam');
  assert.deepEqual(sam, [{ key: 'path', steps: ['partner', 'sister'] }]);
  assert.equal(formatKinship(sam[0], 'ne'), 'जीवनसाथी → दिदी वा बहिनी');
  const withoutJulianParentage = { ...sampleAtlas, edges: sampleAtlas.edges.filter(({ from, to }) => from !== 'mira' || to !== 'julian') };
  assert.deepEqual(deriveKinships(withoutJulianParentage, 'mira', 'julian'), [{ key: 'path', steps: ['mother', 'partner'] }]);
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'rowan'), [{ key: 'spouses_parent' }]);
});

test('does not label an unavailable person or use a link from an unavailable tree', () => {
  assert.deepEqual(deriveKinships({ ...sampleAtlas, trees: sampleAtlas.trees.filter(({ id }) => id !== 'reed') }, 'mira', 'sam'), [{ key: 'unknown' }]);
  assert.deepEqual(deriveKinships(sampleAtlas, 'mira', 'missing'), [{ key: 'unknown' }]);
});
