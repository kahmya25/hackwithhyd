import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/database.js';
import { analyzeIncident, RecommendedSolution } from '../ai/analyzer.js';
import { generateEmbedding } from '../ai/embeddings.js';

const router = Router();

interface IncidentRecord {
  id: string;
  workspace: string;
  title: string;
  description: string;
  error_logs: string;
  affected_service: string;
  severity: string;
  status: string;
  assigned_engineer: string;
  ai_status: string;
  confidence_score: number;
  detected_symptoms: string;
  ai_analysis: string;
  suspected_root_causes: string;
  recommended_solutions: string;
  similar_incidents: string;
  linked_runbook_ids: string;
  root_cause: string;
  resolution_summary: string;
  resolution_steps_tried: string;
  resolution_minutes: number | null;
  fix_successful: number | null;
  is_historical: number;
  embedding: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function serializeIncident(row: IncidentRecord) {
  return {
    id: row.id,
    workspace: row.workspace,
    title: row.title,
    description: row.description,
    errorLogs: row.error_logs,
    affectedService: row.affected_service,
    severity: row.severity,
    status: row.status,
    assignedEngineer: row.assigned_engineer,
    aiStatus: row.ai_status,
    confidenceScore: row.confidence_score,
    detectedSymptoms: safeJson<string[]>(row.detected_symptoms, []),
    aiAnalysis: safeJson(row.ai_analysis, {}),
    suspectedRootCauses: safeJson(row.suspected_root_causes, []),
    recommendedSolutions: safeJson<RecommendedSolution[]>(row.recommended_solutions, []),
    similarIncidents: safeJson(row.similar_incidents, []),
    linkedRunbookIds: safeJson<string[]>(row.linked_runbook_ids, []),
    rootCause: row.root_cause,
    resolutionSummary: row.resolution_summary,
    resolutionStepsTried: safeJson(row.resolution_steps_tried, []),
    resolutionMinutes: row.resolution_minutes,
    fixSuccessful: row.fix_successful === null ? null : Boolean(row.fix_successful),
    isHistorical: Boolean(row.is_historical),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

router.get('/', (req, res) => {
  const db = getDb();
  const { status, severity, service, workspace, historical, search, dateRange } = req.query;

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (status && status !== 'all') {
    if (status === 'active') {
      conditions.push(`status IN ('open', 'investigating', 'mitigated')`);
    } else {
      conditions.push('status = ?');
      params.push(String(status));
    }
  }
  if (severity && severity !== 'all') {
    conditions.push('severity = ?');
    params.push(String(severity));
  }
  if (service && service !== 'all') {
    conditions.push('affected_service = ?');
    params.push(String(service));
  }
  if (workspace && workspace !== 'all') {
    conditions.push('workspace = ?');
    params.push(String(workspace));
  }
  if (historical === 'true') {
    conditions.push(`(is_historical = 1 OR status = 'resolved')`);
  } else if (historical === 'false') {
    conditions.push(`status != 'resolved'`);
  }
  if (dateRange && dateRange !== 'all') {
    const days = dateRange === '24h' ? 1 : dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 0;
    if (days > 0) {
      const cutoff = new Date(Date.now() - days * 86400 * 1000).toISOString();
      conditions.push('created_at >= ?');
      params.push(cutoff);
    }
  }
  if (search) {
    const q = `%${String(search).toLowerCase()}%`;
    conditions.push(
      `(LOWER(id) LIKE ? OR LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(affected_service) LIKE ? OR LOWER(root_cause) LIKE ?)`
    );
    params.push(q, q, q, q, q);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM incidents ${where} ORDER BY created_at DESC`)
    .all(...params) as unknown as IncidentRecord[];

  res.json(rows.map(serializeIncident));
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(req.params.id) as unknown as IncidentRecord | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const timeline = db
    .prepare('SELECT * FROM timeline_events WHERE incident_id = ? ORDER BY timestamp ASC')
    .all(row.id) as Array<{
    id: string;
    incident_id: string;
    timestamp: string;
    actor: string;
    actor_type: string;
    event_type: string;
    title: string;
    detail: string;
    metadata: string;
  }>;

  const runbookIds = safeJson<string[]>(row.linked_runbook_ids, []);
  const linkedRunbooks =
    runbookIds.length > 0
      ? (db
          .prepare(`SELECT * FROM runbooks WHERE id IN (${runbookIds.map(() => '?').join(',')})`)
          .all(...runbookIds) as Array<Record<string, unknown>>).map((rb) => ({
          id: rb.id,
          title: rb.title,
          service: rb.service,
          category: rb.category,
          description: rb.description,
          steps: safeJson(String(rb.steps), []),
          successRate: rb.success_rate,
          timesUsed: rb.times_used,
          avgDurationMins: rb.avg_duration_mins,
        }))
      : [];

  res.json({
    ...serializeIncident(row),
    timeline: timeline.map((t) => ({
      id: t.id,
      incidentId: t.incident_id,
      timestamp: t.timestamp,
      actor: t.actor,
      actorType: t.actor_type,
      eventType: t.event_type,
      title: t.title,
      detail: t.detail,
      metadata: safeJson(t.metadata, {}),
    })),
    linkedRunbooks,
  });
});

router.post('/', async (req, res) => {
  const db = getDb();
  const {
    title,
    description,
    errorLogs = '',
    affectedService,
    severity = 'high',
    assignedEngineer = 'Elena Rostova',
    workspace = 'Production — Core Platform',
  } = req.body as {
    title?: string;
    description?: string;
    errorLogs?: string;
    affectedService?: string;
    severity?: string;
    assignedEngineer?: string;
    workspace?: string;
  };

  if (!title || !description || !affectedService) {
    res.status(400).json({ error: 'title, description, and affectedService are required.' });
    return;
  }

  // Generate next sequential INC-XXX ID
  const allIds = db.prepare('SELECT id FROM incidents').all() as Array<{ id: string }>;
  let maxNum = 148;
  for (const r of allIds) {
    const m = r.id.match(/^INC-(\d+)$/);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  const newId = `INC-${maxNum + 1}`;
  const nowIso = new Date().toISOString();

  const analysis = await analyzeIncident({
    incidentId: newId,
    title,
    description,
    errorLogs,
    affectedService,
    severity,
  });

  db.prepare(`
    INSERT INTO incidents (
      id, workspace, title, description, error_logs, affected_service, severity, status,
      assigned_engineer, ai_status, confidence_score, detected_symptoms, ai_analysis,
      suspected_root_causes, recommended_solutions, similar_incidents, linked_runbook_ids,
      root_cause, resolution_summary, resolution_steps_tried, resolution_minutes,
      fix_successful, is_historical, embedding, created_at, updated_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    newId,
    workspace,
    title,
    description,
    errorLogs,
    affectedService,
    severity,
    'investigating',
    assignedEngineer,
    'completed',
    analysis.confidenceScore,
    JSON.stringify(analysis.detectedSymptoms),
    JSON.stringify(analysis.aiAnalysis),
    JSON.stringify(analysis.suspectedRootCauses),
    JSON.stringify(analysis.recommendedSolutions),
    JSON.stringify(analysis.similarIncidents),
    JSON.stringify(analysis.linkedRunbookIds),
    '',
    '',
    '[]',
    null,
    null,
    0,
    JSON.stringify(analysis.embedding),
    nowIso,
    nowIso,
    null
  );

  const insertTimeline = db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const baseMs = Date.now();
  insertTimeline.run(
    uuidv4(),
    newId,
    new Date(baseMs).toISOString(),
    assignedEngineer,
    'engineer',
    'created',
    'Incident created & queued for AI investigation',
    `Service: ${affectedService} • Severity: ${severity.toUpperCase()}`,
    '{}'
  );
  insertTimeline.run(
    uuidv4(),
    newId,
    new Date(baseMs + 500).toISOString(),
    'ResolveIQ Agent',
    'ai',
    'symptom_detected',
    `Detected ${analysis.detectedSymptoms.length} symptom signature(s)`,
    analysis.detectedSymptoms.join(' • '),
    '{}'
  );
  if (analysis.similarIncidents[0]) {
    insertTimeline.run(
      uuidv4(),
      newId,
      new Date(baseMs + 1000).toISOString(),
      'ResolveIQ Agent',
      'ai',
      'memory_retrieved',
      `Retrieved ${analysis.similarIncidents.length} similar historical incidents (top: ${analysis.similarIncidents[0].incidentId} @ ${analysis.similarIncidents[0].similarity}%)`,
      analysis.similarIncidents[0].rootCause,
      '{}'
    );
  }
  insertTimeline.run(
    uuidv4(),
    newId,
    new Date(baseMs + 1500).toISOString(),
    'ResolveIQ Agent',
    'ai',
    'analysis_completed',
    `AI investigation ready (${analysis.confidenceScore}% confidence)`,
    `Synthesized ${analysis.recommendedSolutions.length} human-gated recommendations.`,
    '{}'
  );

  const created = db.prepare('SELECT * FROM incidents WHERE id = ?').get(newId) as unknown as IncidentRecord;
  res.status(201).json(serializeIncident(created));
});

router.post('/:id/investigate', async (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(req.params.id) as unknown as IncidentRecord | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const analysis = await analyzeIncident({
    incidentId: row.id,
    title: row.title,
    description: row.description,
    errorLogs: row.error_logs,
    affectedService: row.affected_service,
    severity: row.severity,
  });

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE incidents
    SET ai_status = 'completed',
        confidence_score = ?,
        detected_symptoms = ?,
        ai_analysis = ?,
        suspected_root_causes = ?,
        recommended_solutions = ?,
        similar_incidents = ?,
        linked_runbook_ids = ?,
        embedding = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    analysis.confidenceScore,
    JSON.stringify(analysis.detectedSymptoms),
    JSON.stringify(analysis.aiAnalysis),
    JSON.stringify(analysis.suspectedRootCauses),
    JSON.stringify(analysis.recommendedSolutions),
    JSON.stringify(analysis.similarIncidents),
    JSON.stringify(analysis.linkedRunbookIds),
    JSON.stringify(analysis.embedding),
    nowIso,
    row.id
  );

  db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    row.id,
    nowIso,
    'ResolveIQ Agent',
    'ai',
    'analysis_completed',
    `Re-ran AI investigation (${analysis.confidenceScore}% confidence)`,
    analysis.aiAnalysis.evidenceSummary,
    '{}'
  );

  const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(row.id) as unknown as IncidentRecord;
  res.json(serializeIncident(updated));
});

router.post('/:id/recommendations/:recId', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(req.params.id) as unknown as IncidentRecord | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const { action, feedback = '', actor = row.assigned_engineer } = req.body as {
    action: 'accepted' | 'rejected' | 'completed';
    feedback?: string;
    actor?: string;
  };

  if (!['accepted', 'rejected', 'completed'].includes(action)) {
    res.status(400).json({ error: 'Invalid recommendation action' });
    return;
  }

  const solutions = safeJson<RecommendedSolution[]>(row.recommended_solutions, []);
  const target = solutions.find((s) => s.id === req.params.recId);
  if (!target) {
    res.status(404).json({ error: 'Recommendation not found' });
    return;
  }

  const nowIso = new Date().toISOString();
  target.status = action;
  if (feedback) target.feedback = feedback;
  if (action === 'completed') target.completedAt = nowIso;

  let newStatus = row.status;
  if ((action === 'accepted' || action === 'completed') && row.status === 'open') {
    newStatus = 'investigating';
  } else if (action === 'completed' && row.status === 'investigating') {
    newStatus = 'mitigated';
  }

  db.prepare(`
    UPDATE incidents
    SET recommended_solutions = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(JSON.stringify(solutions), newStatus, nowIso, row.id);

  const eventMap = {
    accepted: { type: 'recommendation_accepted', title: 'Human-approved AI recommendation' },
    rejected: { type: 'recommendation_rejected', title: 'Rejected AI recommendation' },
    completed: { type: 'step_completed', title: 'Marked troubleshooting step complete' },
  };

  db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    row.id,
    nowIso,
    actor,
    'engineer',
    eventMap[action].type,
    eventMap[action].title,
    `${target.action}${feedback ? ` — Note: ${feedback}` : ''}`,
    JSON.stringify({ riskLevel: target.riskLevel, supportingIncidentId: target.supportingIncidentId })
  );

  res.json({ ok: true, recommendedSolutions: solutions, status: newStatus });
});

router.post('/:id/notes', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, assigned_engineer FROM incidents WHERE id = ?')
    .get(req.params.id) as { id: string; assigned_engineer: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const { note, actor = row.assigned_engineer } = req.body as { note?: string; actor?: string };
  if (!note || !note.trim()) {
    res.status(400).json({ error: 'Note text is required' });
    return;
  }

  const nowIso = new Date().toISOString();
  const eventId = uuidv4();
  db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(eventId, row.id, nowIso, actor, 'engineer', 'note_added', 'Engineer investigation note', note.trim(), '{}');

  db.prepare('UPDATE incidents SET updated_at = ? WHERE id = ?').run(nowIso, row.id);

  res.status(201).json({
    id: eventId,
    incidentId: row.id,
    timestamp: nowIso,
    actor,
    actorType: 'engineer',
    eventType: 'note_added',
    title: 'Engineer investigation note',
    detail: note.trim(),
  });
});

router.post('/:id/resolve', async (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(req.params.id) as unknown as IncidentRecord | undefined;

  if (!row) {
    res.status(404).json({ error: 'Incident not found' });
    return;
  }

  const {
    rootCause,
    resolutionSummary,
    fixSuccessful = true,
    resolutionMinutes,
    actor = row.assigned_engineer,
    createPostMortem = true,
  } = req.body as {
    rootCause?: string;
    resolutionSummary?: string;
    fixSuccessful?: boolean;
    resolutionMinutes?: number;
    actor?: string;
    createPostMortem?: boolean;
  };

  if (!rootCause || !resolutionSummary) {
    res.status(400).json({ error: 'rootCause and resolutionSummary are required to commit resolution to memory.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const elapsedMins =
    resolutionMinutes ??
    Math.max(4, Math.round((Date.now() - new Date(row.created_at).getTime()) / 60000));

  const solutions = safeJson<RecommendedSolution[]>(row.recommended_solutions, []);
  const stepsTried = solutions
    .filter((s) => s.status !== 'pending')
    .map((s) => ({
      step: s.action,
      outcome: s.status === 'rejected' ? 'failed' : 'worked',
      notes: s.feedback || `Confidence ${s.confidence}%`,
    }));

  if (stepsTried.length === 0) {
    stepsTried.push({ step: resolutionSummary, outcome: fixSuccessful ? 'worked' : 'failed', notes: 'Manual resolution' });
  }

  // Enrich embedding with confirmed root cause & resolution so memory improves
  const enrichedText = `${row.title}\n${row.description}\n${row.affected_service}\n${row.error_logs}\n${rootCause}\n${resolutionSummary}`;
  const updatedEmbedding = await generateEmbedding(enrichedText);

  db.prepare(`
    UPDATE incidents
    SET status = 'resolved',
        root_cause = ?,
        resolution_summary = ?,
        resolution_steps_tried = ?,
        resolution_minutes = ?,
        fix_successful = ?,
        is_historical = 1,
        embedding = ?,
        updated_at = ?,
        resolved_at = ?
    WHERE id = ?
  `).run(
    rootCause,
    resolutionSummary,
    JSON.stringify(stepsTried),
    elapsedMins,
    fixSuccessful ? 1 : 0,
    JSON.stringify(updatedEmbedding),
    nowIso,
    nowIso,
    row.id
  );

  db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uuidv4(),
    row.id,
    nowIso,
    actor,
    'engineer',
    'resolved',
    `Incident resolved in ${elapsedMins}m & committed to persistent memory`,
    `Root cause: ${rootCause}`,
    '{}'
  );

  let createdPmId: string | null = null;
  if (createPostMortem) {
    const pmCount = db.prepare('SELECT id FROM post_mortems').all() as Array<{ id: string }>;
    let maxPm = 4;
    for (const p of pmCount) {
      const m = p.id.match(/^PM-(\d+)$/);
      if (m) maxPm = Math.max(maxPm, parseInt(m[1], 10));
    }
    createdPmId = `PM-${String(maxPm + 1).padStart(2, '0')}`;
    const worked = stepsTried.filter((s) => s.outcome === 'worked').map((s) => s.step);
    const failed = stepsTried.filter((s) => s.outcome === 'failed').map((s) => s.step);

    db.prepare(`
      INSERT INTO post_mortems (
        id, incident_id, title, service, severity, author, summary, root_cause,
        what_worked, what_failed, action_items, lessons_learned, committed_to_memory, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      createdPmId,
      row.id,
      `Post-Mortem: ${row.title}`,
      row.affected_service,
      row.severity,
      actor,
      `${row.title} impacted ${row.affected_service} and was resolved in ${elapsedMins} minutes. ${resolutionSummary}`,
      rootCause,
      JSON.stringify(worked.length ? worked : [resolutionSummary]),
      JSON.stringify(failed),
      JSON.stringify([
        { id: uuidv4(), task: `Update runbook checks for ${row.affected_service}`, owner: actor, status: 'open' },
      ]),
      `Verified resolution for ${row.affected_service}: ${resolutionSummary}`,
      1,
      nowIso
    );

    db.prepare(`
      INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      uuidv4(),
      row.id,
      new Date(Date.now() + 200).toISOString(),
      'ResolveIQ Agent',
      'ai',
      'postmortem_committed',
      `Generated Post-Mortem ${createdPmId} & updated vector memory`,
      'Future similar incidents will now retrieve this confirmed root cause and fix.',
      '{}'
    );
  }

  const updated = db.prepare('SELECT * FROM incidents WHERE id = ?').get(row.id) as unknown as IncidentRecord;
  res.json({ incident: serializeIncident(updated), postMortemId: createdPmId });
});

export default router;
