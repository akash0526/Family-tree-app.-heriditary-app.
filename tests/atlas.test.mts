import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { findConnection, neighborsOf, sampleAtlas } from '../lib/atlas.ts';
import { familyLines, oakPeople } from '../lib/oak-layout.ts';

test('finds a short connection across trees using one shared person', () => {
  assert.deepEqual(findConnection(sampleAtlas, 'mira', 'sam'), [
    { personId: 'mira', via: null }, { personId: 'alex', via: 'partner' }, { personId: 'sam', via: 'sibling' },
  ]);
  assert.deepEqual(findConnection(sampleAtlas, 'alex', 'rowan'), [
    { personId: 'alex', via: null }, { personId: 'rowan', via: 'parent' },
  ]);
});

test('expresses relationships from the direction in which they are traversed', () => {
  assert.deepEqual(findConnection(sampleAtlas, 'ivy', 'elena'), [
    { personId: 'ivy', via: null }, { personId: 'sam', via: 'parent' }, { personId: 'alex', via: 'sibling' },
    { personId: 'mira', via: 'partner' }, { personId: 'elena', via: 'parent' },
  ]);
  assert.equal(findConnection(sampleAtlas, 'rowan', 'alex')?.[1].via, 'child');
});

test('does not walk through a person or tree missing from the supplied graph', () => {
  assert.equal(findConnection({ ...sampleAtlas, people: sampleAtlas.people.filter(({ id }) => id !== 'alex') }, 'mira', 'sam'), null);
  assert.equal(findConnection({ ...sampleAtlas, trees: sampleAtlas.trees.filter(({ id }) => id !== 'reed') }, 'mira', 'sam'), null);
  assert.equal(findConnection(sampleAtlas, 'unknown', 'sam'), null);
  assert.deepEqual(findConnection(sampleAtlas, 'sam', 'sam'), [{ personId: 'sam', via: null }]);
});

test('only shows neighbors from the currently explored tree', () => {
  assert.deepEqual(neighborsOf(sampleAtlas, 'alex', 'wren').map(({ person }) => person.id), ['mira', 'noah', 'ada']);
  assert.deepEqual(neighborsOf(sampleAtlas, 'alex', 'reed').map(({ person }) => person.id), ['rowan', 'sam']);
});

test('every person has one map node and can reach everyone through direct family links', () => {
  assert.deepEqual(Object.keys(oakPeople).sort(), sampleAtlas.people.map(({ id }) => id).sort());
  const directGraph = { ...sampleAtlas, edges: sampleAtlas.edges.filter(({ forward }) => forward !== 'sibling') };
  for (const { id } of sampleAtlas.people) {
    for (const { id: other } of sampleAtlas.people) assert.ok(findConnection(directGraph, id, other), `${id} to ${other}`);
  }
});

test('couples share a row, and repeating a confirmed connection does not repeat its drawn line', () => {
  const unique = familyLines(sampleAtlas.edges, oakPeople);
  const repeated = familyLines([...sampleAtlas.edges, ...sampleAtlas.edges], oakPeople);
  assert.deepEqual(repeated, unique);
  assert.ok(unique.couples.every(({ a, b }) => a.y === b.y));
  assert.equal(unique.couples.length, 3);
  assert.equal(unique.branches.length, 5);
});
