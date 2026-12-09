import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import peopleRouter from './routes/people.js';
import treeRouter from './routes/tree.js';
import { storageMode } from './storage/index.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '256kb' }));

/* Liveness / configuration probe (used by Render health checks) */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, storage: storageMode });
});

app.use('/api/people', peopleRouter);
app.use('/api/tree', treeRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

/* Central error handler — routes throw { status, message } */
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || 'Internal server error' });
});

const port = Number(process.env.PORT) || 3001;
app.listen(port, '0.0.0.0', () => {
  console.log(`Vansh API listening on :${port} (storage: ${storageMode})`);
});
