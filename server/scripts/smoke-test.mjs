// Smoke test verifying ResolveIQ backend API, seeding, AI analysis, similarity search, and memory persistence.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const server = spawn('node', ['dist/index.js'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: '4099', DB_PATH: './data/resolveiq-smoke.db' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Server startup timeout')), 10000);
  server.stdout.on('data', (chunk) => {
    if (chunk.toString().includes('listening')) {
      clearTimeout(timeout);
      resolve();
    }
  });
  server.stderr.on('data', (chunk) => {
    console.error('STDERR:', chunk.toString());
  });
});

const base = 'http://localhost:4099/api';

try {
  const health = await fetch(`${base}/health`).then((r) => r.json());
  assert.equal(health.status, 'healthy');

  const overview = await fetch(`${base}/analytics/overview`).then((r) => r.json());
  assert.ok(overview.kpis.totalIncidents >= 14, 'Expected seeded incidents');

  const incidents = await fetch(`${base}/incidents`).then((r) => r.json());
  assert.ok(incidents.length >= 14);

  // Create new incident and trigger AI investigation
  const created = await fetch(`${base}/incidents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Payment service returning HTTP 500 errors during peak',
      description: 'HikariPool timeouts causing HTTP 500 errors',
      errorLogs: 'ERROR HikariPool-1 - Connection is not available, request timed out after 30001ms. HTTP 500',
      affectedService: 'payment-service',
      severity: 'critical',
    }),
  }).then((r) => r.json());

  assert.ok(created.id.startsWith('INC-'));
  assert.equal(created.aiStatus, 'completed');
  assert.ok(created.confidenceScore >= 70, `Expected high confidence, got ${created.confidenceScore}`);
  assert.ok(created.similarIncidents.length >= 1, 'Expected historical matches');
  assert.ok(created.recommendedSolutions.length >= 1, 'Expected recommendations');

  // Accept recommendation
  const recId = created.recommendedSolutions[0].id;
  const recRes = await fetch(`${base}/incidents/${created.id}/recommendations/${recId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'accepted' }),
  }).then((r) => r.json());
  assert.equal(recRes.ok, true);

  // Similar incident finder
  const sim = await fetch(`${base}/memory/similar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Payment service returning HTTP 500 errors',
      affectedService: 'payment-service',
      errorLogs: 'HikariPool-1 connection timeout HTTP 500',
    }),
  }).then((r) => r.json());
  assert.ok(sim.matches.length > 0);
  assert.equal(sim.matches[0].incidentId, 'INC-102');

  // Graph endpoint
  const graph = await fetch(`${base}/memory/graph`).then((r) => r.json());
  assert.ok(graph.nodes.length > 10 && graph.edges.length > 10);

  // Settings never leak API key
  const settings = await fetch(`${base}/settings`).then((r) => r.json());
  assert.equal(settings.requireHumanApproval, true);
  assert.equal('aiApiKey' in settings, false);

  console.log('ALL SMOKE TESTS PASSED:', {
    createdId: created.id,
    topMatch: sim.matches[0].incidentId,
    topSimilarity: sim.matches[0].similarity,
    graphNodes: graph.nodes.length,
  });
} finally {
  server.kill();
}
