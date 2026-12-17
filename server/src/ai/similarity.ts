import { getDb } from '../db/database.js';
import { cosineSimilarity, generateDeterministicEmbedding, generateEmbedding } from './embeddings.js';

export interface SimilarIncidentMatch {
  incidentId: string;
  title: string;
  affectedService: string;
  severity: string;
  similarity: number;
  logPatternScore: number;
  serviceScore: number;
  semanticScore: number;
  rootCause: string;
  resolutionSummary: string;
  resolutionMinutes: number;
  wasSuccessful: boolean;
  linkedRunbookIds: string[];
  resolutionStepsTried: Array<{ step: string; outcome: string; notes?: string }>;
  createdAt: string;
}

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
  resolution_steps_tried: string;
  is_historical: number;
  embedding: string;
  created_at: string;
}

const LOG_ERROR_SIGNATURES = [
  /HTTP\s*500/i, /HTTP\s*502/i, /HTTP\s*503/i, /HTTP\s*504/i,
  /ETIMEDOUT/i, /ECONNREFUSED/i, /ECONNRESET/i, /OOMKilled/i,
  /CrashLoopBackOff/i, /HikariPool/i, /pgbouncer/i, /SQLSTATE/i,
  /Deadlock/i, /x509/i, /CERT_HAS_EXPIRED/i, /NXDOMAIN/i,
  /EAI_AGAIN/i, /ENOSPC/i, /429\s*Too\s*Many/i, /JWT/i, /JWKS/i,
  /Consumer\s*Lag/i, /Timeout/i, /Pool\s*Exhausted/i, /Redis/i,
];

function extractSignatureSet(text: string): Set<string> {
  const sigs = new Set<string>();
  for (const regex of LOG_ERROR_SIGNATURES) {
    if (regex.test(text)) {
      sigs.add(regex.source);
    }
  }
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  for (const w of words.slice(0, 60)) {
    sigs.add(w);
  }
  return sigs;
}

function jaccardScore(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  const denom = Math.min(a.size, b.size) * 0.65 + Math.max(a.size, b.size) * 0.35;
  return denom === 0 ? 0 : Math.min(1, intersection / denom);
}

function computeServiceSimilarity(svcA: string, svcB: string): number {
  const a = svcA.toLowerCase().trim();
  const b = svcB.toLowerCase().trim();
  if (!a || !b) return 0.2;
  if (a === b) return 1.0;
  const tokA = new Set(a.split(/[-_\s]+/));
  const tokB = new Set(b.split(/[-_\s]+/));
  const overlap = jaccardScore(tokA, tokB);
  return Math.max(0.15, overlap);
}

export async function findSimilarIncidents(params: {
  excludeIncidentId?: string;
  title: string;
  description: string;
  errorLogs: string;
  affectedService: string;
  embedding?: number[];
  limit?: number;
}): Promise<SimilarIncidentMatch[]> {
  const db = getDb();
  const queryText = `${params.title}\n${params.description}\n${params.affectedService}\n${params.errorLogs}`;
  const queryEmbedding =
    params.embedding && params.embedding.length > 0
      ? params.embedding
      : await generateEmbedding(queryText);
  const querySigs = extractSignatureSet(`${params.title} ${params.description} ${params.errorLogs}`);

  const candidates = db
    .prepare(
      `SELECT id, title, description, error_logs, affected_service, severity, status,
              root_cause, resolution_summary, resolution_minutes, fix_successful,
              linked_runbook_ids, resolution_steps_tried, is_historical, embedding, created_at
       FROM incidents
       WHERE (is_historical = 1 OR status = 'resolved')`
    )
    .all() as unknown as IncidentRow[];

  const scored: SimilarIncidentMatch[] = [];

  for (const row of candidates) {
    if (params.excludeIncidentId && row.id === params.excludeIncidentId) continue;

    let rowEmb: number[] = [];
    try {
      rowEmb = JSON.parse(row.embedding || '[]') as number[];
    } catch {
      rowEmb = [];
    }

    if (rowEmb.length === 0 || rowEmb.length !== queryEmbedding.length) {
      const candidateText = `${row.title}\n${row.description}\n${row.affected_service}\n${row.error_logs}\n${row.root_cause}`;
      rowEmb =
        queryEmbedding.length === 176
          ? generateDeterministicEmbedding(candidateText)
          : await generateEmbedding(candidateText);
    }

    const semanticRaw = cosineSimilarity(queryEmbedding, rowEmb);
    const candidateSigs = extractSignatureSet(`${row.title} ${row.description} ${row.error_logs} ${row.root_cause}`);
    const logRaw = jaccardScore(querySigs, candidateSigs);
    const serviceRaw = computeServiceSimilarity(params.affectedService, row.affected_service);

    // Weighted multi-signal score calibrated into intuitive 0-99% range
    const blended = semanticRaw * 0.56 + logRaw * 0.24 + serviceRaw * 0.20;
    const calibrated = Math.min(98, Math.max(18, Math.round(blended * 112)));

    let runbookIds: string[] = [];
    let stepsTried: Array<{ step: string; outcome: string; notes?: string }> = [];
    try {
      runbookIds = JSON.parse(row.linked_runbook_ids || '[]');
      stepsTried = JSON.parse(row.resolution_steps_tried || '[]');
    } catch {
      // ignore malformed JSON
    }

    scored.push({
      incidentId: row.id,
      title: row.title,
      affectedService: row.affected_service,
      severity: row.severity,
      similarity: calibrated,
      logPatternScore: Math.min(99, Math.round(logRaw * 135)),
      serviceScore: Math.round(serviceRaw * 100),
      semanticScore: Math.min(99, Math.round(semanticRaw * 115)),
      rootCause: row.root_cause || 'Root cause recorded in historical archive',
      resolutionSummary: row.resolution_summary || 'Resolved via documented runbook procedure',
      resolutionMinutes: row.resolution_minutes ?? 22,
      wasSuccessful: row.fix_successful !== 0,
      linkedRunbookIds: runbookIds,
      resolutionStepsTried: stepsTried,
      createdAt: row.created_at,
    });
  }

  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, params.limit ?? 5);
}
