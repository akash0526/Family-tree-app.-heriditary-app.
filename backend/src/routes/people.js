import { Router } from 'express';
import { store } from '../storage/index.js';
import { ah, httpError } from '../util.js';

const router = Router();

function validate(person) {
  if (!person || typeof person.name !== 'string' || !person.name.trim()) {
    throw httpError(400, 'person.name is required');
  }
}

function parseBody(req) {
  const { person, parents = [], spouse = '' } = req.body || {};
  validate(person);
  return {
    person: { ...person, name: person.name.trim() },
    parents: Array.isArray(parents) ? parents.filter((p) => typeof p === 'string') : [],
    spouse: typeof spouse === 'string' ? spouse : '',
  };
}

/* GET /api/people — all people, ordered by name */
router.get(
  '/',
  ah(async (req, res) => {
    const { people } = await store.getTree();
    res.json(people);
  })
);

/* POST /api/people — create a person (+ their parents & spouse) */
router.post(
  '/',
  ah(async (req, res) => {
    const { person, parents, spouse } = parseBody(req);
    const created = await store.createPerson(person, parents, spouse);
    res.status(201).json({ person: created });
  })
);

/* PUT /api/people/:id — update a person (+ replace their parents & spouse) */
router.put(
  '/:id',
  ah(async (req, res) => {
    const { person, parents, spouse } = parseBody(req);
    const updated = await store.updatePerson(req.params.id, person, parents, spouse);
    res.json({ person: updated });
  })
);

/* DELETE /api/people/:id — remove a person (relationships cascade) */
router.delete(
  '/:id',
  ah(async (req, res) => {
    await store.deletePerson(req.params.id);
    res.json({ ok: true });
  })
);

export default router;
