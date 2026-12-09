import { Router } from 'express';
import { store } from '../storage/index.js';
import { ah } from '../util.js';

const router = Router();

/* GET /api/tree — the whole tree: people + relationships */
router.get(
  '/',
  ah(async (req, res) => {
    res.json(await store.getTree());
  })
);

/* POST /api/tree/sample — load the sample family (only if empty) */
router.post(
  '/sample',
  ah(async (req, res) => {
    await store.createSampleIfEmpty();
    res.status(201).json(await store.getTree());
  })
);

export default router;
