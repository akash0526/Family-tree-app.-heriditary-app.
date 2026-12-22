export const NAME_LIMIT = 80;

export type Person = { id: string; name: string };
export type Parentage = 'unspecified' | 'biological' | 'adoptive' | 'step';
export type RelativeKind = 'parent' | 'partner' | 'child';

export type Relationship =
  | { kind: 'parent-child'; parentId: string; childId: string; parentage: Parentage }
  | { kind: 'partner'; firstId: string; secondId: string };

export type FamilyTree = {
  name: string;
  startId: string;
  people: Person[];
  relationships: Relationship[];
};

function cleanName(value: string) {
  const name = value.trim();
  if (!name || name.length > NAME_LIMIT) {
    throw new Error(`Enter a name between 1 and ${NAME_LIMIT} characters.`);
  }
  return name;
}

export function createTree(name: string, startName: string, startId: string): FamilyTree {
  return {
    name: cleanName(name),
    startId,
    people: [{ id: startId, name: cleanName(startName) }],
    relationships: [],
  };
}

export function addRelative(
  tree: FamilyTree,
  focusId: string,
  person: Person,
  kind: RelativeKind,
  parentage: Parentage = 'unspecified',
): FamilyTree {
  if (!tree.people.some(({ id }) => id === focusId)) throw new Error('Select someone first.');
  if (tree.people.some(({ id }) => id === person.id)) throw new Error('That person already exists.');

  const relationship: Relationship = kind === 'partner'
    ? { kind: 'partner', firstId: focusId, secondId: person.id }
    : {
        kind: 'parent-child',
        parentId: kind === 'parent' ? person.id : focusId,
        childId: kind === 'parent' ? focusId : person.id,
        parentage,
      };

  return {
    ...tree,
    people: [...tree.people, { ...person, name: cleanName(person.name) }],
    relationships: [...tree.relationships, relationship],
  };
}

type Relative = { person: Person; parentage?: Parentage };

export function relativesOf(tree: FamilyTree, focusId: string): Record<RelativeKind, Relative[]> {
  const people = new Map(tree.people.map((person) => [person.id, person]));
  const groups: Record<RelativeKind, Relative[]> = { parent: [], partner: [], child: [] };

  function add(kind: RelativeKind, id: string, parentage?: Parentage) {
    const person = people.get(id);
    if (person) groups[kind].push({ person, parentage });
  }

  for (const relationship of tree.relationships) {
    if (relationship.kind === 'partner') {
      if (relationship.firstId === focusId) add('partner', relationship.secondId);
      if (relationship.secondId === focusId) add('partner', relationship.firstId);
    } else {
      if (relationship.parentId === focusId) add('child', relationship.childId, relationship.parentage);
      if (relationship.childId === focusId) add('parent', relationship.parentId, relationship.parentage);
    }
  }
  return groups;
}

export const exampleTree: FamilyTree = {
  name: 'The Wren family',
  startId: 'mira',
  people: [
    { id: 'mira', name: 'Mira Wren' },
    { id: 'elena', name: 'Elena Wren' },
    { id: 'julian', name: 'Julian Wren' },
    { id: 'alex', name: 'Alex Reed' },
    { id: 'noah', name: 'Noah Reed' },
    { id: 'aya', name: 'Aya Reed' },
  ],
  relationships: [
    { kind: 'parent-child', parentId: 'elena', childId: 'mira', parentage: 'unspecified' },
    { kind: 'parent-child', parentId: 'julian', childId: 'mira', parentage: 'unspecified' },
    { kind: 'partner', firstId: 'mira', secondId: 'alex' },
    { kind: 'parent-child', parentId: 'mira', childId: 'noah', parentage: 'unspecified' },
    { kind: 'parent-child', parentId: 'mira', childId: 'aya', parentage: 'unspecified' },
    { kind: 'parent-child', parentId: 'alex', childId: 'noah', parentage: 'unspecified' },
    { kind: 'parent-child', parentId: 'alex', childId: 'aya', parentage: 'unspecified' },
  ],
};
