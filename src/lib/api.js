import { seedTree } from '../../shared/seed.js';

/* ------------------------------------------------------------------ *
 *  Data layer.
 *
 *  API mode (VITE_API_URL set) → talks to the Express backend in
 *                                /backend, which stores data in
 *                                Supabase (or its in-memory demo store).
 *  Demo mode (no VITE_API_URL) → data lives in this browser only.
 * ------------------------------------------------------------------ */

const API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const apiMode = Boolean(API_URL);

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(API_URL + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    throw new Error((data && data.error) || `API request failed (${res.status})`);
  }
  return data;
}

/* Ask the backend what it is running (supabase vs in-memory store). */
export async function getHealth() {
  if (!apiMode) return { ok: true, storage: 'local' };
  try {
    return await api('/api/health');
  } catch {
    return { ok: false };
  }
}

/* ------------------------- Demo mode (localStorage) --------------- */

const LS_KEY = 'vansh:tree:v1';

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

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ------------------------------ Public API ------------------------ */

export async function loadTree() {
  if (apiMode) return api('/api/tree');
  return localLoad();
}

/* Insert or update a person, then replace the relationships this
   form manages for them (their own parents + their spouse). */
export async function savePerson(person, { parents = [], spouse = '' } = {}) {
  if (apiMode) {
    const payload = { person, parents, spouse };
    const data = person.id
      ? await api(`/api/people/${person.id}`, { method: 'PUT', body: payload })
      : await api('/api/people', { method: 'POST', body: payload });
    return data.person;
  }

  const record = { ...person };
  if (!record.id) record.id = newId();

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
  parents
    .filter(Boolean)
    .forEach((pid) =>
      data.relationships.push({ id: newId(), type: 'parent', person_a: pid, person_b: record.id })
    );
  if (spouse) {
    data.relationships.push({ id: newId(), type: 'spouse', person_a: record.id, person_b: spouse });
  }
  localSave(data);
  return record;
}

export async function deletePerson(id) {
  if (apiMode) {
    await api(`/api/people/${id}`, { method: 'DELETE' });
    return;
  }
  const data = localLoad();
  data.people = data.people.filter((p) => p.id !== id);
  data.relationships = data.relationships.filter(
    (r) => r.person_a !== id && r.person_b !== id
  );
  localSave(data);
}

/* Load the sample family into whatever store is active. */
export async function loadSampleTree() {
  if (apiMode) {
    await api('/api/tree/sample', { method: 'POST' });
    return;
  }
  localSave(seedTree());
}
