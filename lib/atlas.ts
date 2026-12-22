export type AtlasPerson = {
  id: string;
  name: string;
  initials: string;
  bio: string;
  /** Known demo/profile facts used only for relationship wording, never inferred from names. */
  kinshipGender?: 'female' | 'male';
  birthYear?: number;
  social?: { platform: string; handle: string }[];
};

export type AtlasTree = { id: string; name: string; memberIds: readonly string[] };
export type Relation = 'parent' | 'child' | 'partner' | 'sibling';

export type AtlasEdge = {
  treeId: string;
  from: string;
  to: string;
  forward: Relation;
  reverse: Relation;
  married?: boolean;
};

export type AtlasGraph = {
  people: readonly AtlasPerson[];
  trees: readonly AtlasTree[];
  edges: readonly AtlasEdge[];
};

export type Hop = { personId: string; via: Relation | null };

// For a real deployment, supply only authorized people, trees, and edges from the server.
// The client-side tree filter here is for browsing the fictional preview, not access control.
export function neighborsOf(graph: AtlasGraph, personId: string, treeId?: string) {
  const people = new Map(graph.people.map((person) => [person.id, person]));
  const neighbors: { person: AtlasPerson; relation: Relation }[] = [];
  for (const edge of graph.edges) {
    if (treeId && edge.treeId !== treeId) continue;
    const endpoint = edge.from === personId ? edge.to : edge.to === personId ? edge.from : undefined;
    const person = endpoint ? people.get(endpoint) : undefined;
    if (person) neighbors.push({ person, relation: edge.from === personId ? edge.forward : edge.reverse });
  }
  return neighbors;
}

export function findConnection(graph: AtlasGraph, from: string, to: string): Hop[] | null {
  const knownPeople = new Set(graph.people.map(({ id }) => id));
  if (!knownPeople.has(from) || !knownPeople.has(to)) return null;
  const treeIds = new Set(graph.trees.map(({ id }) => id));
  const adjacent = new Map<string, { id: string; via: Relation }[]>();
  const add = (start: string, id: string, via: Relation) => {
    const row = adjacent.get(start);
    if (row) row.push({ id, via });
    else adjacent.set(start, [{ id, via }]);
  };
  for (const edge of graph.edges) {
    if (!treeIds.has(edge.treeId) || !knownPeople.has(edge.from) || !knownPeople.has(edge.to)) continue;
    add(edge.from, edge.to, edge.forward);
    add(edge.to, edge.from, edge.reverse);
  }
  const queue = [from];
  const previous = new Map<string, { id: string; via: Relation } | null>([[from, null]]);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (id === to) {
      const path: Hop[] = [];
      let cursor = id;
      let step = previous.get(cursor);
      while (step) {
        path.push({ personId: cursor, via: step.via });
        cursor = step.id;
        step = previous.get(cursor);
      }
      path.push({ personId: cursor, via: null });
      return path.reverse();
    }
    for (const next of adjacent.get(id) ?? []) {
      if (previous.has(next.id)) continue;
      previous.set(next.id, { id, via: next.via });
      queue.push(next.id);
    }
  }
  return null;
}

export const sampleAtlas: AtlasGraph = {
  people: [
    { id: 'mira', name: 'Mira Wren', initials: 'MW', bio: 'Keeps the family stories, recipes, and old photographs in one place.', social: [{ platform: 'Instagram', handle: '@mira.wren' }] },
    { id: 'elena', name: 'Elena Hart', initials: 'EH', kinshipGender: 'female', bio: 'Mira’s parent and the keeper of the Sunday lunch tradition. Elena appears in both the Hart and Wren trees.' },
    { id: 'nora', name: 'Nora Hart', initials: 'NH', kinshipGender: 'female', bio: 'Elena’s parent. Still keeps a handwritten book of family recipes.' },
    { id: 'leo', name: 'Leo Hart', initials: 'LH', kinshipGender: 'male', bio: 'Elena’s parent. Loves a walk through the woods.' },
    { id: 'arjun', name: 'Arjun Hart', initials: 'AH', kinshipGender: 'male', bio: 'Elena’s brother and Mira’s uncle on her mother’s side.' },
    { id: 'julian', name: 'Julian Wren', initials: 'JW', kinshipGender: 'male', bio: 'Mira’s parent. Loves a good photo album.' },
    { id: 'noah', name: 'Noah Wren', initials: 'NW', kinshipGender: 'male', bio: 'Mira and Alex’s child. Likes making up stories on family walks.' },
    { id: 'ada', name: 'Ada Wren', initials: 'AW', kinshipGender: 'female', bio: 'Mira and Alex’s child. Always on the lookout for interesting leaves.' },
    { id: 'alex', name: 'Alex Reed', initials: 'AR', kinshipGender: 'female', bio: 'Mira’s partner and Sam’s sibling. Alex appears in both family trees.', social: [{ platform: 'Instagram', handle: '@alex.reed' }, { platform: 'LinkedIn', handle: 'Alex Reed' }] },
    { id: 'rowan', name: 'Rowan Reed', initials: 'RR', bio: 'Parent of Alex and Sam. Always planning the next family get-together.' },
    { id: 'sam', name: 'Sam Reed', initials: 'SR', kinshipGender: 'female', bio: 'Alex’s sibling and Ivy’s parent.', social: [{ platform: 'Instagram', handle: '@sam.reed' }] },
    { id: 'ivy', name: 'Ivy Reed', initials: 'IR', bio: 'Sam’s child and the youngest member of the Reed branch.' },
  ],
  trees: [
    { id: 'wren', name: 'Wren family', memberIds: ['elena', 'julian', 'mira', 'alex', 'noah', 'ada'] },
    { id: 'reed', name: 'Reed family', memberIds: ['rowan', 'alex', 'sam', 'ivy'] },
    { id: 'hart', name: 'Hart family', memberIds: ['nora', 'leo', 'elena', 'arjun'] },
  ],
  edges: [
    { treeId: 'wren', from: 'mira', to: 'elena', forward: 'parent', reverse: 'child' },
    { treeId: 'wren', from: 'mira', to: 'julian', forward: 'parent', reverse: 'child' },
    { treeId: 'wren', from: 'mira', to: 'alex', forward: 'partner', reverse: 'partner', married: true },
    { treeId: 'wren', from: 'mira', to: 'noah', forward: 'child', reverse: 'parent' },
    { treeId: 'wren', from: 'elena', to: 'julian', forward: 'partner', reverse: 'partner' },
    { treeId: 'wren', from: 'alex', to: 'noah', forward: 'child', reverse: 'parent' },
    { treeId: 'wren', from: 'mira', to: 'ada', forward: 'child', reverse: 'parent' },
    { treeId: 'wren', from: 'alex', to: 'ada', forward: 'child', reverse: 'parent' },
    { treeId: 'hart', from: 'nora', to: 'leo', forward: 'partner', reverse: 'partner' },
    { treeId: 'hart', from: 'elena', to: 'nora', forward: 'parent', reverse: 'child' },
    { treeId: 'hart', from: 'elena', to: 'leo', forward: 'parent', reverse: 'child' },
    { treeId: 'hart', from: 'arjun', to: 'nora', forward: 'parent', reverse: 'child' },
    { treeId: 'hart', from: 'arjun', to: 'leo', forward: 'parent', reverse: 'child' },
    { treeId: 'reed', from: 'alex', to: 'rowan', forward: 'parent', reverse: 'child' },
    { treeId: 'reed', from: 'alex', to: 'sam', forward: 'sibling', reverse: 'sibling' },
    { treeId: 'reed', from: 'sam', to: 'rowan', forward: 'parent', reverse: 'child' },
    { treeId: 'reed', from: 'sam', to: 'ivy', forward: 'child', reverse: 'parent' },
  ],
};
