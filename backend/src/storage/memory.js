/* In-memory storage — used when the backend has no Supabase credentials.
   Great for local development and demos; data resets on restart. */

import { randomUUID } from 'node:crypto';
import { SEED_PEOPLE, SEED_RELATIONSHIPS } from '../../../shared/seed.js';
import { httpError } from '../util.js';

let people = SEED_PEOPLE.map((p) => ({ ...p }));
let relationships = SEED_RELATIONSHIPS.map((r) => ({ ...r }));

/* Replace the relationships this API manages for a person:
   their own parents + their spouse. (Relationships where they are
   the PARENT of someone else are left untouched.) */
function replaceManaged(id, parents, spouse) {
  relationships = relationships.filter(
    (r) =>
      !(
        (r.type === 'parent' && r.person_b === id) ||
        (r.type === 'spouse' && (r.person_a === id || r.person_b === id))
      )
  );
  (parents || [])
    .filter(Boolean)
    .forEach((pid) =>
      relationships.push({ id: randomUUID(), type: 'parent', person_a: pid, person_b: id })
    );
  if (spouse) {
    relationships.push({ id: randomUUID(), type: 'spouse', person_a: id, person_b: spouse });
  }
}

export async function getTree() {
  return { people: [...people], relationships: [...relationships] };
}

export async function createPerson(person, parents, spouse) {
  const record = { ...person, id: person.id || randomUUID() };
  people.push(record);
  replaceManaged(record.id, parents, spouse);
  return record;
}

export async function updatePerson(id, person, parents, spouse) {
  const idx = people.findIndex((p) => p.id === id);
  if (idx === -1) throw httpError(404, 'Person not found');
  const record = { ...person, id };
  people[idx] = record;
  replaceManaged(id, parents, spouse);
  return record;
}

export async function deletePerson(id) {
  const idx = people.findIndex((p) => p.id === id);
  if (idx === -1) throw httpError(404, 'Person not found');
  people.splice(idx, 1);
  relationships = relationships.filter(
    (r) => r.person_a !== id && r.person_b !== id
  );
}

export async function createSampleIfEmpty() {
  if (people.length) throw httpError(409, 'The tree already has people');
  people = SEED_PEOPLE.map((p) => ({ ...p }));
  relationships = SEED_RELATIONSHIPS.map((r) => ({ ...r }));
}
