import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/database.js';

const router = Router();

interface RunbookRow {
  id: string;
  title: string;
  service: string;
  category: string;
  description: string;
  steps: string;
  linked_root_causes: string;
  success_rate: number;
  times_used: number;
  avg_duration_mins: number;
  updated_at: string;
}

function serializeRunbook(row: RunbookRow) {
  return {
    id: row.id,
    title: row.title,
    service: row.service,
    category: row.category,
    description: row.description,
    steps: JSON.parse(row.steps || '[]'),
    linkedRootCauses: JSON.parse(row.linked_root_causes || '[]'),
    successRate: row.success_rate,
    timesUsed: row.times_used,
    avgDurationMins: row.avg_duration_mins,
    updatedAt: row.updated_at,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM runbooks ORDER BY times_used DESC').all() as unknown as RunbookRow[];
  res.json(rows.map(serializeRunbook));
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM runbooks WHERE id = ?').get(req.params.id) as unknown as RunbookRow | undefined;
  if (!row) {
    res.status(404).json({ error: 'Runbook not found' });
    return;
  }
  res.json(serializeRunbook(row));
});

router.post('/', (req, res) => {
  const db = getDb();
  const { title, service, category = 'Operations', description, steps = [], linkedRootCauses = [] } = req.body as {
    title?: string;
    service?: string;
    category?: string;
    description?: string;
    steps?: Array<{ title: string; description: string; command?: string; riskLevel?: string; requiresApproval?: boolean }>;
    linkedRootCauses?: string[];
  };

  if (!title || !service || !description) {
    res.status(400).json({ error: 'title, service, and description are required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM runbooks').all() as Array<{ id: string }>;
  let maxNum = 6;
  for (const r of existing) {
    const m = r.id.match(/^RB-(\d+)$/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const newId = `RB-${String(maxNum + 1).padStart(2, '0')}`;
  const nowIso = new Date().toISOString();

  const normalizedSteps = steps.map((s, idx) => ({
    id: uuidv4(),
    title: s.title || `Step ${idx + 1}`,
    description: s.description || '',
    command: s.command || '',
    riskLevel: s.riskLevel || 'low',
    requiresApproval: s.requiresApproval ?? true,
  }));

  db.prepare(`
    INSERT INTO runbooks (id, title, service, category, description, steps, linked_root_causes, success_rate, times_used, avg_duration_mins, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId,
    title,
    service,
    category,
    description,
    JSON.stringify(normalizedSteps),
    JSON.stringify(linkedRootCauses),
    100,
    0,
    15,
    nowIso
  );

  const created = db.prepare('SELECT * FROM runbooks WHERE id = ?').get(newId) as unknown as RunbookRow;
  res.status(201).json(serializeRunbook(created));
});

export default router;
