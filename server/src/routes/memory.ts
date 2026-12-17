import { Router } from 'express';
import { getDb } from '../db/database.js';
import { findSimilarIncidents } from '../ai/similarity.js';
import { generateEmbedding } from '../ai/embeddings.js';

const router = Router();

interface IncidentRow {
  id: string;
  title: string;
  description: string;
  error_logs: string;
  affected_service: string;
  severity: string;
  status: string;
  root_cause: string;
  resolution_summary: string;
  resolution_minutes: number | null;
  fix_successful: number | null;
  linked_runbook_ids: string;
  detected_symptoms: string;
  is_historical: number;
  created_at: string;
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

router.post('/similar', async (req, res) => {
  const db = getDb();
  const { incidentId, title, description, errorLogs, affectedService, limit = 6 } = req.body as {
    incidentId?: string;
    title?: string;
    description?: string;
    errorLogs?: string;
    affectedService?: string;
    limit?: number;
  };

  if (incidentId) {
    const row = db.prepare('SELECT * FROM incidents WHERE id = ?').get(incidentId) as unknown as IncidentRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Incident not found' });
      return;
    }
    const matches = await findSimilarIncidents({
      excludeIncidentId: row.id,
      title: row.title,
      description: row.description,
      errorLogs: row.error_logs,
      affectedService: row.affected_service,
      limit,
    });
    res.json({ queryIncidentId: row.id, matches });
    return;
  }

  if (!title && !errorLogs && !description) {
    res.status(400).json({ error: 'Provide incidentId or search text (title/description/errorLogs).' });
    return;
  }

  const matches = await findSimilarIncidents({
    title: title || '',
    description: description || '',
    errorLogs: errorLogs || '',
    affectedService: affectedService || '',
    limit,
  });

  res.json({ queryIncidentId: null, matches });
});

router.post('/query', async (req, res) => {
  const { query, service = '' } = req.body as { query?: string; service?: string };
  if (!query || !query.trim()) {
    res.status(400).json({ error: 'Query text is required' });
    return;
  }
  const embedding = await generateEmbedding(`${query}\n${service}`);
  const matches = await findSimilarIncidents({
    title: query,
    description: query,
    errorLogs: query,
    affectedService: service,
    embedding,
    limit: 6,
  });
  res.json({ query, vectorDimensions: embedding.length, matches });
});

router.get('/graph', (_req, res) => {
  const db = getDb();
  const incidents = db.prepare('SELECT * FROM incidents ORDER BY created_at DESC').all() as unknown as IncidentRow[];
  const runbooks = db.prepare('SELECT id, title, service, category, success_rate FROM runbooks').all() as Array<{
    id: string;
    title: string;
    service: string;
    category: string;
    success_rate: number;
  }>;

  type NodeType = 'incident' | 'service' | 'root_cause' | 'runbook';
  interface GraphNode {
    id: string;
    label: string;
    type: NodeType;
    severity?: string;
    status?: string;
    service?: string;
    meta: Record<string, unknown>;
  }
  interface GraphEdge {
    id: string;
    source: string;
    target: string;
    relation: string;
  }

  const nodesMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  for (const rb of runbooks) {
    nodesMap.set(`rb:${rb.id}`, {
      id: `rb:${rb.id}`,
      label: `${rb.id}: ${rb.title}`,
      type: 'runbook',
      service: rb.service,
      meta: { runbookId: rb.id, category: rb.category, successRate: rb.success_rate },
    });
  }

  for (const inc of incidents) {
    const incNodeId = `inc:${inc.id}`;
    nodesMap.set(incNodeId, {
      id: incNodeId,
      label: `${inc.id}`,
      type: 'incident',
      severity: inc.severity,
      status: inc.status,
      service: inc.affected_service,
      meta: {
        incidentId: inc.id,
        title: inc.title,
        rootCause: inc.root_cause,
        resolutionSummary: inc.resolution_summary,
        resolutionMinutes: inc.resolution_minutes,
        isHistorical: Boolean(inc.is_historical),
      },
    });

    // Service node
    const svcId = `svc:${inc.affected_service}`;
    if (!nodesMap.has(svcId)) {
      nodesMap.set(svcId, {
        id: svcId,
        label: inc.affected_service,
        type: 'service',
        service: inc.affected_service,
        meta: { incidentCount: 1 },
      });
    } else {
      const existing = nodesMap.get(svcId)!;
      existing.meta.incidentCount = Number(existing.meta.incidentCount || 0) + 1;
    }
    edges.push({
      id: `e-${incNodeId}-${svcId}`,
      source: incNodeId,
      target: svcId,
      relation: 'affected_service',
    });

    // Root cause node (for historical/resolved or top suspected)
    const rcText = inc.root_cause?.trim();
    if (rcText) {
      const shortRc = rcText.length > 48 ? `${rcText.slice(0, 45)}...` : rcText;
      const rcKey = `rc:${rcText.toLowerCase().slice(0, 36)}`;
      if (!nodesMap.has(rcKey)) {
        nodesMap.set(rcKey, {
          id: rcKey,
          label: shortRc,
          type: 'root_cause',
          service: inc.affected_service,
          meta: { fullText: rcText, linkedIncidents: [inc.id] },
        });
      } else {
        const list = nodesMap.get(rcKey)!.meta.linkedIncidents as string[];
        if (!list.includes(inc.id)) list.push(inc.id);
      }
      edges.push({
        id: `e-${incNodeId}-${rcKey}`,
        source: incNodeId,
        target: rcKey,
        relation: 'caused_by',
      });
    }

    // Runbook edges
    const rbIds = safeJson<string[]>(inc.linked_runbook_ids, []);
    for (const rbId of rbIds) {
      const rbNodeId = `rb:${rbId}`;
      if (nodesMap.has(rbNodeId)) {
        edges.push({
          id: `e-${incNodeId}-${rbNodeId}`,
          source: incNodeId,
          target: rbNodeId,
          relation: 'remediated_by',
        });
      }
    }
  }

  // Link runbooks to their primary services
  for (const rb of runbooks) {
    const svcId = `svc:${rb.service}`;
    if (nodesMap.has(svcId)) {
      edges.push({
        id: `e-rb:${rb.id}-${svcId}`,
        source: `rb:${rb.id}`,
        target: svcId,
        relation: 'protects_service',
      });
    }
  }

  res.json({
    nodes: Array.from(nodesMap.values()),
    edges,
    stats: {
      totalNodes: nodesMap.size,
      totalEdges: edges.length,
      incidentNodes: incidents.length,
      runbookNodes: runbooks.length,
    },
  });
});

export default router;
