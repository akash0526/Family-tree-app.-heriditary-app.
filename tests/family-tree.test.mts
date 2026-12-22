import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { addRelative, createTree, exampleTree, NAME_LIMIT, relativesOf } from '../lib/family-tree.ts';

const start = () => createTree(' Test family ', ' Casey ', 'casey');

test('starts with one named person and no relatives', () => {
  const tree = start();
  assert.deepEqual(tree, {
    name: 'Test family', startId: 'casey', people: [{ id: 'casey', name: 'Casey' }], relationships: [],
  });
  assert.deepEqual(relativesOf(tree, 'casey'), { parent: [], child: [], partner: [] });
});

test('a parent is a child in the reverse view, with the same parentage', () => {
  const tree = addRelative(start(), 'casey', { id: 'rae', name: 'Rae' }, 'parent', 'adoptive');
  assert.deepEqual(relativesOf(tree, 'casey').parent, [{ person: { id: 'rae', name: 'Rae' }, parentage: 'adoptive' }]);
  assert.deepEqual(relativesOf(tree, 'rae').child, [{ person: { id: 'casey', name: 'Casey' }, parentage: 'adoptive' }]);
});

test('adding a child points to the correct parent and does not mutate the previous tree', () => {
  const before = start();
  const after = addRelative(before, 'casey', { id: 'ash', name: ' Ash ' }, 'child', 'step');
  assert.equal(before.people.length, 1);
  assert.equal(before.relationships.length, 0);
  assert.equal(relativesOf(after, 'ash').parent[0].person.id, 'casey');
  assert.deepEqual(relativesOf(after, 'casey').child[0], {
    person: { id: 'ash', name: 'Ash' }, parentage: 'step',
  });
});

test('partners appear in both directions without implying other relationships', () => {
  let tree = addRelative(start(), 'casey', { id: 'rae', name: 'Rae' }, 'partner');
  tree = addRelative(tree, 'casey', { id: 'ash', name: 'Ash' }, 'partner');
  assert.deepEqual(relativesOf(tree, 'casey').partner.map(({ person }) => person.id), ['rae', 'ash']);
  const rae = relativesOf(tree, 'rae');
  assert.deepEqual(rae.partner.map(({ person }) => person.id), ['casey']);
  assert.deepEqual(rae.child, []);
});

test('a person can appear in more than one branch without being duplicated', () => {
  const { parent } = relativesOf(exampleTree, 'noah');
  assert.deepEqual(parent.map(({ person }) => person.id), ['mira', 'alex']);
  assert.equal(relativesOf(exampleTree, 'mira').child[0].person, relativesOf(exampleTree, 'alex').child[0].person);
});

test('rejects invalid names, unknown focus IDs and duplicate person IDs', () => {
  const tree = start();
  assert.throws(() => createTree(' ', 'Casey', 'casey'), /Enter a name/);
  assert.throws(() => createTree('Tree', 'x'.repeat(NAME_LIMIT + 1), 'casey'), /Enter a name/);
  assert.throws(() => addRelative(tree, 'missing', { id: 'ash', name: 'Ash' }, 'child'), /Select someone/);
  assert.throws(() => addRelative(tree, 'casey', { id: 'casey', name: 'Casey' }, 'parent'), /already exists/);
});
