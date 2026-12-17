import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getDb } from './db/database.js';
import { seedDatabaseIfEmpty } from './db/seed.js';
import incidentsRouter from './routes/incidents.js';
import memoryRouter from './routes/memory.js';
import runbooksRouter from './routes/runbooks.js';
import postmortemsRouter from './routes/postmortems.js';
import analyticsRouter from './routes/analytics.js';
import settingsRouter from './routes/settings.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'healthy',
    service: 'ResolveIQ API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/incidents', incidentsRouter);
app.use('/api/memory', memoryRouter);
app.use('/api/runbooks', runbooksRouter);
app.use('/api/postmortems', postmortemsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/settings', settingsRouter);

async function bootstrap() {
  getDb();
  await seedDatabaseIfEmpty(false);

  app.listen(PORT, () => {
    console.log(`ResolveIQ backend listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start ResolveIQ server:', err);
  process.exit(1);
});
