import { findConnection } from './atlas.ts';
import type { AtlasGraph, AtlasPerson, Relation } from './atlas.ts';

export type KinshipLocale = 'en' | 'ne';

// Keys are data, never translations. The Nepali catalog starts with common
// terms and uses a description where the usual term varies or needs more facts.
const catalog = {
  self: ['You', 'तपाईं'],
  unknown: ['Relationship unknown', 'नाता थाहा छैन'],
  parent: ['Parent', 'आमा वा बुबा'],
  mother: ['Mother', 'आमा'],
  father: ['Father', 'बुबा'],
  child: ['Child', 'सन्तान'],
  son: ['Son', 'छोरा'],
  daughter: ['Daughter', 'छोरी'],
  partner: ['Partner', 'जीवनसाथी'],
  spouse: ['Spouse', 'जीवनसाथी'],
  wife: ['Wife', 'श्रीमती'],
  husband: ['Husband', 'श्रीमान्'],
  sibling: ['Sibling', 'दाजुभाइ वा दिदीबहिनी'],
  brother: ['Brother', 'दाजु वा भाइ'],
  elder_brother: ['Older brother', 'दाजु'],
  younger_brother: ['Younger brother', 'भाइ'],
  sister: ['Sister', 'दिदी वा बहिनी'],
  elder_sister: ['Older sister', 'दिदी'],
  younger_sister: ['Younger sister', 'बहिनी'],
  grandparent: ['Grandparent', 'हजुरबा वा हजुरआमा'],
  grandmother: ['Grandmother', 'हजुरआमा'],
  grandfather: ['Grandfather', 'हजुरबा'],
  maternal_grandmother: ['Maternal grandmother', 'मावली हजुरआमा'],
  maternal_grandfather: ['Maternal grandfather', 'मावली हजुरबा'],
  paternal_grandmother: ['Paternal grandmother', 'बुबाकी आमा'],
  paternal_grandfather: ['Paternal grandfather', 'बुबाका बुबा'],
  grandchild: ['Grandchild', 'नाति वा नातिनी'],
  grandson: ['Grandson', 'नाति'],
  granddaughter: ['Granddaughter', 'नातिनी'],
  maternal_uncle: ['Maternal uncle', 'मामा'],
  maternal_aunt: ['Maternal aunt', 'आमाकी दिदी वा बहिनी'],
  paternal_uncle: ['Paternal uncle', 'बुबाका दाजु वा भाइ'],
  fathers_elder_brother: ['Father’s older brother', 'ठूलाबुबा'],
  fathers_younger_brother: ['Father’s younger brother', 'काका'],
  paternal_aunt: ['Paternal aunt', 'फुपू'],
  mother_in_law: ['Mother-in-law', 'सासू'],
  father_in_law: ['Father-in-law', 'ससुरा'],
  spouses_parent: ['Spouse’s parent', 'जीवनसाथीका आमा वा बुबा'],
  spouses_sibling: ['Spouse’s sibling', 'जीवनसाथीका दाजुभाइ वा दिदीबहिनी'],
  spouses_brother: ['Spouse’s brother', 'जीवनसाथीका दाजु वा भाइ'],
  spouses_sister: ['Spouse’s sister', 'जीवनसाथीकी दिदी वा बहिनी'],
  wifes_sister: ['Wife’s sister', 'श्रीमतीकी दिदी वा बहिनी'],
  wifes_elder_sister: ['Wife’s older sister', 'श्रीमतीकी दिदी'],
  wifes_younger_sister: ['Wife’s younger sister', 'श्रीमतीकी बहिनी'],
} as const satisfies Record<string, readonly [string, string]>;

export type RelationshipKey = keyof typeof catalog;
export function kinshipLabel(key: RelationshipKey, locale: KinshipLocale) {
  return catalog[key][locale === 'ne' ? 1 : 0];
}

export type Kinship = { key: RelationshipKey } | { key: 'path'; steps: RelationshipKey[] };
export function formatKinship(value: Kinship, locale: KinshipLocale) {
  return value.key === 'path' ? value.steps.map((step) => kinshipLabel(step, locale)).join(' → ') : kinshipLabel(value.key, locale);
}

type Step = { person: AtlasPerson; relation: Relation; married: boolean };

function byGender(person: AtlasPerson, female: RelationshipKey, male: RelationshipKey, neutral: RelationshipKey) {
  return person.kinshipGender === 'female' ? female : person.kinshipGender === 'male' ? male : neutral;
}

function seniority(a: AtlasPerson, b: AtlasPerson) {
  if (a.birthYear === undefined || b.birthYear === undefined || a.birthYear === b.birthYear) return 'unknown';
  return a.birthYear < b.birthYear ? 'older' : 'younger';
}

function direct(step: Step, from: AtlasPerson): RelationshipKey {
  const person = step.person;
  switch (step.relation) {
    case 'parent': return byGender(person, 'mother', 'father', 'parent');
    case 'child': return byGender(person, 'daughter', 'son', 'child');
    case 'partner': return step.married ? byGender(person, 'wife', 'husband', 'spouse') : 'partner';
    case 'sibling': {
      const age = seniority(person, from);
      return byGender(person, age === 'older' ? 'elder_sister' : age === 'younger' ? 'younger_sister' : 'sister',
        age === 'older' ? 'elder_brother' : age === 'younger' ? 'younger_brother' : 'brother', 'sibling');
    }
  }
}

function recognize(steps: Step[], viewer: AtlasPerson): RelationshipKey | undefined {
  const last = steps.at(-1);
  if (!last) return;
  const form = steps.map(({ relation }) => relation).join('/');
  const first = steps[0];
  const person = last.person;
  if (steps.length === 1) return direct(first, viewer);
  switch (form) {
    case 'parent/child': return direct({ ...last, relation: 'sibling' }, viewer);
    case 'parent/parent':
      if (first.person.kinshipGender === 'female') return byGender(person, 'maternal_grandmother', 'maternal_grandfather', 'grandparent');
      if (first.person.kinshipGender === 'male') return byGender(person, 'paternal_grandmother', 'paternal_grandfather', 'grandparent');
      return byGender(person, 'grandmother', 'grandfather', 'grandparent');
    case 'child/child': return byGender(person, 'granddaughter', 'grandson', 'grandchild');
    case 'parent/sibling': case 'parent/parent/child':
      if (first.person.kinshipGender === 'female') {
        return person.kinshipGender === 'female' ? 'maternal_aunt' : person.kinshipGender === 'male' ? 'maternal_uncle' : undefined;
      }
      if (first.person.kinshipGender === 'male') {
        const age = seniority(person, first.person);
        return person.kinshipGender === 'female' ? 'paternal_aunt' : person.kinshipGender === 'male'
          ? age === 'older' ? 'fathers_elder_brother' : age === 'younger' ? 'fathers_younger_brother' : 'paternal_uncle' : undefined;
      }
      return;
    case 'partner/parent': return first.married ? byGender(person, 'mother_in_law', 'father_in_law', 'spouses_parent') : undefined;
    case 'partner/sibling': case 'partner/parent/child':
      if (!first.married) return;
      if (first.person.kinshipGender === 'female' && person.kinshipGender === 'female') {
        const age = seniority(person, first.person);
        return age === 'older' ? 'wifes_elder_sister' : age === 'younger' ? 'wifes_younger_sister' : 'wifes_sister';
      }
      return byGender(person, 'spouses_sister', 'spouses_brother', 'spouses_sibling');
  }
}

// Only follow prefixes needed by the starter catalog, not every possible simple
// path. Explicit and shared-parent sibling routes can yield the same term.
const expandable = new Set(['parent', 'child', 'partner', 'parent/parent', 'partner/parent']);

/** Supply only people and links the viewer is permitted to see. */
export function deriveKinships(graph: AtlasGraph, from: string, to: string): Kinship[] {
  const people = new Map(graph.people.map((person) => [person.id, person]));
  const foundViewer = people.get(from);
  if (!foundViewer || !people.has(to)) return [{ key: 'unknown' }];
  // Named with an explicit type rather than relying on the check above: `visit` below is a
  // hoisted declaration, and TypeScript does not carry a narrowing into one.
  const viewer: AtlasPerson = foundViewer;
  if (from === to) return [{ key: 'self' }];
  const trees = new Set(graph.trees.map(({ id }) => id));
  const adjacency = new Map<string, Step[]>();
  function add(start: string, person: AtlasPerson, relation: Relation, married: boolean) {
    const list = adjacency.get(start) ?? [];
    list.push({ person, relation, married });
    adjacency.set(start, list);
  }
  for (const edge of graph.edges) {
    const a = people.get(edge.from);
    const b = people.get(edge.to);
    if (!a || !b || !trees.has(edge.treeId)) continue;
    add(a.id, b, edge.forward, edge.married === true);
    add(b.id, a, edge.reverse, edge.married === true);
  }
  const matches = new Map<RelationshipKey, number>();
  const visited = new Set([from]);
  function visit(id: string, trail: Step[], prefix: string) {
    for (const step of adjacency.get(id) ?? []) {
      if (visited.has(step.person.id)) continue;
      const path = [...trail, step];
      if (step.person.id === to) {
        const key = recognize(path, viewer);
        if (key) matches.set(key, Math.min(path.length, matches.get(key) ?? Infinity));
      } else {
        const form = prefix ? `${prefix}/${step.relation}` : step.relation;
        if (!expandable.has(form)) continue;
        visited.add(step.person.id);
        visit(step.person.id, path, form);
        visited.delete(step.person.id);
      }
    }
  }
  visit(from, [], '');
  if (matches.size) return [...matches].sort(([a, aLength], [b, bLength]) => aLength - bLength || a.localeCompare(b, 'en')).map(([key]) => ({ key }));

  const path = findConnection(graph, from, to);
  if (!path) return [{ key: 'unknown' }];
  // Each hop is labelled by the link as recorded between that pair, so a path crossing a
  // partnership keeps its recorded marriage status. If a hop cannot be matched to a stored
  // edge, the whole fallback is worse than saying "unknown": a partially translated chain
  // reads like a derivation the data supports.
  const steps: RelationshipKey[] = [];
  for (let index = 1; index < path.length; index++) {
    const prior = people.get(path[index - 1].personId);
    const hop = path[index];
    if (!prior) return [{ key: 'unknown' }];
    const step = (adjacency.get(prior.id) ?? []).find(({ person, relation }) => person.id === hop.personId && relation === hop.via);
    if (!step) return [{ key: 'unknown' }];
    steps.push(direct(step, prior));
  }
  return [{ key: 'path', steps }];
}
