/* Supabase storage — used when SUPABASE_URL + a key are set in the
   backend environment. Schema lives in backend/schema.sql. */

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { SEED_PEOPLE, SEED_RELATIONSHIPS } from '../../../shared/seed.js';
import { httpError } from '../util.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;

/* Postgres error codes that mean "bad input", not "server broke". */
function mapError(error) {
  const badInput = ['23505', '23514', '23503', '22007', '22008'].includes(error.code);
  return httpError(badInput ? 400 : 500, `Supabase: ${error.message}`);
}

export async function getTree() {
  const [people, rels] = await Promise.all([
    supabase.from('people').select('*').order('name'),
    supabase.from('relationships').select('*'),
  ]);
  if (people.error) throw mapError(people.error);
  if (rels.error) throw mapError(rels.error);
  return { people: people.data ?? [], relationships: rels.data ?? [] };
}

/* The relationships the API manages for a person: their own parents
   and their spouse. Relationships where they are the PARENT of
   someone else are left untouched. */
async function replaceManaged(id, parents, spouse) {
  await supabase
    .from('relationships')
    .delete()
    .eq('type', 'parent')
    .eq('person_b', id);
  await supabase
    .from('relationships')
    .delete()
    .eq('type', 'spouse')
    .or(`person_a.eq.${id},person_b.eq.${id}`);

  const rows = [
    ...(parents || [])
      .filter(Boolean)
      .map((pid) => ({ type: 'parent', person_a: pid, person_b: id })),
    ...(spouse ? [{ type: 'spouse', person_a: id, person_b: spouse }] : []),
  ];
  if (rows.length) {
    const { error } = await supabase.from('relationships').insert(rows);
    if (error) throw mapError(error);
  }
}

export async function createPerson(person, parents, spouse) {
  const record = { ...person };
  if (!record.id) record.id = randomUUID();
  const { error } = await supabase.from('people').insert(record);
  if (error) throw mapError(error);
  await replaceManaged(record.id, parents, spouse);
  return record;
}

export async function updatePerson(id, person, parents, spouse) {
  const record = { ...person, id };
  const { data, error } = await supabase
    .from('people')
    .update(record)
    .eq('id', id)
    .select('id');
  if (error) throw mapError(error);
  if (!data?.length) throw httpError(404, 'Person not found');
  await replaceManaged(id, parents, spouse);
  return record;
}

export async function deletePerson(id) {
  const { data, error } = await supabase
    .from('people')
    .delete()
    .eq('id', id)
    .select('id');
  if (error) throw mapError(error);
  if (!data?.length) throw httpError(404, 'Person not found');
  // relationships cascade via the FK in schema.sql
}

export async function createSampleIfEmpty() {
  const { data, error } = await supabase.from('people').select('id').limit(1);
  if (error) throw mapError(error);
  if (data?.length) throw httpError(409, 'The tree already has people');

  const idMap = new Map(SEED_PEOPLE.map((p) => [p.id, randomUUID()]));
  const people = SEED_PEOPLE.map((p) => ({ ...p, id: idMap.get(p.id) }));
  const rels = SEED_RELATIONSHIPS.map((r) => ({
    type: r.type,
    person_a: idMap.get(r.person_a),
    person_b: idMap.get(r.person_b),
  }));

  const { error: pErr } = await supabase.from('people').insert(people);
  if (pErr) throw mapError(pErr);
  const { error: rErr } = await supabase.from('relationships').insert(rels);
  if (rErr) throw mapError(rErr);
}
