import { supabase, isCloudMode } from './supabaseClient';
import { seedTree, SEED_PEOPLE, SEED_RELATIONSHIPS } from '../data/seed';

const LS_KEY = 'vansh:tree:v1';

/* ------------------------------------------------------------------ *
 *  Local (Demo mode) helpers
 * ------------------------------------------------------------------ */

function localLoad() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    console.warn('Failed to read local tree', err);
  }
  const seeded = seedTree();
  localSave(seeded);
  return seeded;
}

function localSave(data) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('Failed to save local tree', err);
  }
}

/* ------------------------------------------------------------------ *
 *  Public API — same signatures in both modes
 * ------------------------------------------------------------------ */

export const cloudMode = isCloudMode;

export async function loadTree() {
  if (isCloudMode) {
    const [people, rels] = await Promise.all([
      supabase.from('people').select('*').order('name'),
      supabase.from('relationships').select('*'),
    ]);
    if (people.error) throw new Error(`Supabase: ${people.error.message}`);
    if (rels.error) throw new Error(`Supabase: ${rels.error.message}`);
    return { people: people.data ?? [], relationships: rels.data ?? [] };
  }
  return localLoad();
}

/* Insert or update a person, then replace the relationships the form
   manages for them (their own parents + their spouse). Relationships
   where they ARE the parent of someone else are left untouched. */
export async function savePerson(person, { parents = [], spouse = '' } = {}) {
  const isNew = !person.id;
  const record = { ...person };
  if (isNew) record.id = newId();

  if (isCloudMode) {
    const { error } = await supabase.from('people').upsert(record);
    if (error) throw new Error(`Supabase: ${error.message}`);

    // clear relationships this form owns
    await supabase
      .from('relationships')
      .delete()
      .eq('type', 'parent')
      .eq('person_b', record.id);
    await supabase
      .from('relationships')
      .delete()
      .eq('type', 'spouse')
      .or(`person_a.eq.${record.id},person_b.eq.${record.id}`);

    const rows = [
      ...parents.filter(Boolean).map((pid) => ({
        type: 'parent',
        person_a: pid,
        person_b: record.id,
      })),
      ...(spouse ? [{ type: 'spouse', person_a: record.id, person_b: spouse }] : []),
    ];
    if (rows.length) {
      const { error: relErr } = await supabase.from('relationships').insert(rows);
      if (relErr) throw new Error(`Supabase: ${relErr.message}`);
    }
    return record;
  }

  const data = localLoad();
  const idx = data.people.findIndex((p) => p.id === record.id);
  if (idx >= 0) data.people[idx] = record;
  else data.people.push(record);

  data.relationships = data.relationships.filter(
    (r) =>
      !(
        (r.type === 'parent' && r.person_b === record.id) ||
        (r.type === 'spouse' && (r.person_a === record.id || r.person_b === record.id))
      )
  );
  parents.filter(Boolean).forEach((pid) =>
    data.relationships.push({ id: newId(), type: 'parent', person_a: pid, person_b: record.id })
  );
  if (spouse) {
    data.relationships.push({ id: newId(), type: 'spouse', person_a: record.id, person_b: spouse });
  }
  localSave(data);
  return record;
}

export async function deletePerson(id) {
  if (isCloudMode) {
    // FKs cascade in the schema; delete person only.
    const { error } = await supabase.from('people').delete().eq('id', id);
    if (error) throw new Error(`Supabase: ${error.message}`);
    return;
  }
  const data = localLoad();
  data.people = data.people.filter((p) => p.id !== id);
  data.relationships = data.relationships.filter(
    (r) => r.person_a !== id && r.person_b !== id
  );
  localSave(data);
}

/* Insert the sample family into whatever store is active. */
export async function loadSampleTree() {
  if (isCloudMode) {
    const idMap = new Map(SEED_PEOPLE.map((p) => [p.id, newId()]));
    const people = SEED_PEOPLE.map((p) => ({ ...p, id: idMap.get(p.id) }));
    const rels = SEED_RELATIONSHIPS.map((r) => ({
      type: r.type,
      person_a: idMap.get(r.person_a),
      person_b: idMap.get(r.person_b),
    }));
    const { error: pErr } = await supabase.from('people').insert(people);
    if (pErr) throw new Error(`Supabase: ${pErr.message}`);
    const { error: rErr } = await supabase.from('relationships').insert(rels);
    if (rErr) throw new Error(`Supabase: ${rErr.message}`);
    return;
  }
  localSave(seedTree());
}

export function resetDemoTree() {
  localSave(seedTree());
}

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
