import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/database.js';

const router = Router();

interface PostMortemRow {
  id: string;
  incident_id: string;
  title: string;
  service: string;
  severity: string;
  author: string;
  summary: string;
  root_cause: string;
  what_worked: string;
  what_failed: string;
  action_items: string;
  lessons_learned: string;
  committed_to_memory: number;
  created_at: string;
}

function serializePM(row: PostMortemRow) {
  return {
    id: row.id,
    incidentId: row.incident_id,
    title: row.title,
    service: row.service,
    severity: row.severity,
    author: row.author,
    summary: row.summary,
    rootCause: row.root_cause,
    whatWorked: JSON.parse(row.what_worked || '[]'),
    whatFailed: JSON.parse(row.what_failed || '[]'),
    actionItems: JSON.parse(row.action_items || '[]'),
    lessonsLearned: row.lessons_learned,
    committedToMemory: Boolean(row.committed_to_memory),
    createdAt: row.created_at,
  };
}

router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM post_mortems ORDER BY created_at DESC').all() as unknown as PostMortemRow[];
  res.json(rows.map(serializePM));
});

router.post('/generate/:incidentId', (req, res) => {
  const db = getDb();
  const inc = db.prepare('SELECT * FROM incidents WHERE id = ?').get(req.params.incidentId) as
    | {
        id: string;
        title: string;
        affected_service: string;
        severity: string;
        assigned_engineer: string;
        root_cause: string;
        resolution_summary: string;
        resolution_minutes: number | null;
        resolution_steps_tried: string;
        suspected_root_causes: string;
      }
    | undefined;

  if (!inc) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const existingPm = db
    .prepare('SELECT * FROM post_mortems WHERE incident_id = ?')
    .get(inc.id) as unknown as PostMortemRow | undefined;
  if (existingPm) {
    res.json(serializePM(existingPm));
    return;
  }

  const pms = db.prepare('SELECT id FROM post_mortems').all() as Array<{ id: string }>;
  let maxPm = 4;
  for (const p of pms) {
    const m = p.id.match(/^PM-(\d+)$/);
    if (m) maxPm = Math.max(maxPm, parseInt(m[1], 10));
  }
  const newId = `PM-${String(maxPm + 1).padStart(2, '0')}`;

  let suspected: Array<{ cause: string }> = [];
  let stepsTried: Array<{ step: string; outcome: string }> = [];
  try {
    suspected = JSON.parse(inc.suspected_root_causes || '[]');
    stepsTried = JSON.parse(inc.resolution_steps_tried || '[]');
  } catch {
    // ignore
  }

  const rootCause = inc.root_cause || suspected[0]?.cause || 'Root cause under final confirmation';
  const resolution = inc.resolution_summary || 'Mitigated using ResolveIQ recommended remediation steps';
  const worked = stepsTried.filter((s) => s.outcome === 'worked').map((s) => s.step);
  const failed = stepsTried.filter((s) => s.outcome === 'failed').map((s) => s.step);

  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO post_mortems (
      id, incident_id, title, service, severity, author, summary, root_cause,
      what_worked, what_failed, action_items, lessons_learned, committed_to_memory, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId,
    inc.id,
    inc.title,
    inc.affected_service,
    inc.severity,
    inc.assigned_engineer,
    `Incident ${inc.id} affected ${inc.affected_service} (${inc.severity} severity)${inc.resolution_minutes ? ` and was resolved in ${inc.resolution_minutes} minutes` : ''}. ${resolution}`,
    rootCause,
    JSON.stringify(worked.length ? worked : [resolution]),
    JSON.stringify(failed),
    JSON.stringify([
      { id: uuidv4(), task: `Add automated canary alert for ${inc.affected_service}`, owner: inc.assigned_engineer, status: 'open' },
      { id: uuidv4(), task: `Update runbook verification steps for ${rootCause.slice(0, 48)}`, owner: inc.assigned_engineer, status: 'open' },
    ]),
    `When ${inc.affected_service} exhibits these log patterns, prioritize checking "${rootCause}" before restarting pods.`,
    1,
    nowIso
  );

  const created = db.prepare('SELECT * FROM post_mortems WHERE id = ?').get(newId) as unknown as PostMortemRow;
  res.status(201).json(serializePM(created));
});

router.post('/:id/commit', (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM post_mortems WHERE id = ?').get(req.params.id) as unknown as PostMortemRow | undefined;
  if (!row) {
    res.status(404).json({ error: 'Post-mortem not found' });
    return;
  }
  const newVal = row.committed_to_memory ? 0 : 1;
  db.prepare('UPDATE post_mortems SET committed_to_memory = ? WHERE id = ?').run(newVal, row.id);
  const updated = db.prepare('SELECT * FROM post_mortems WHERE id = ?').get(row.id) as unknown as PostMortemRow;
  res.json(serializePM(updated));
});

export default router;
