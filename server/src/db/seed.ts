import { v4 as uuidv4 } from 'uuid';
import { getDb } from './database.js';
import { generateDeterministicEmbedding } from '../ai/embeddings.js';
import { analyzeIncident } from '../ai/analyzer.js';

export async function seedDatabaseIfEmpty(forceReset = false): Promise<void> {
  const db = getDb();

  if (forceReset) {
    db.exec(`
      DELETE FROM timeline_events;
      DELETE FROM post_mortems;
      DELETE FROM runbooks;
      DELETE FROM incidents;
    `);
  }

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM incidents').get() as { cnt: number };
  if (countRow.cnt > 0) return;

  // 1. Default Settings
  const defaultSettings: Array<[string, string]> = [
    ['ai_provider', process.env.AI_PROVIDER || 'deterministic'],
    ['ai_base_url', process.env.AI_BASE_URL || 'https://api.openai.com/v1'],
    ['ai_model', process.env.AI_MODEL || 'gpt-4o-mini'],
    ['ai_embedding_model', process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small'],
    ['ai_api_key', process.env.AI_API_KEY || ''],
    ['similarity_threshold', '65'],
    ['require_human_approval', 'true'],
    ['qdrant_url', process.env.QDRANT_URL || ''],
    ['chroma_url', process.env.CHROMA_URL || ''],
  ];
  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v);
  }

  // 2. Runbooks
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 86400 * 1000).toISOString();

  const runbooks = [
    {
      id: 'RB-01',
      title: 'PgBouncer & PostgreSQL Connection Pool Recovery',
      service: 'payment-service',
      category: 'Database',
      description: 'Safe triage and recovery procedure when HikariCP or PgBouncer exhausts max_connections under burst load.',
      steps: [
        {
          id: 'rb1-1',
          title: 'Inspect active & idle-in-transaction PostgreSQL sessions',
          description: 'Identify queries holding transactions open for > 30s without committing.',
          command: "psql -h pg-primary.internal -c \"SELECT pid, usename, state, now() - xact_start AS duration, left(query, 80) FROM pg_stat_activity WHERE state != 'idle' ORDER BY duration DESC LIMIT 20;\"",
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb1-2',
          title: 'Terminate orphaned idle-in-transaction connections',
          description: 'Safely terminate backend PIDs idle in transaction for over 5 minutes.',
          command: "psql -h pg-primary.internal -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle in transaction' AND now() - state_change > interval '5 minutes';\"",
          riskLevel: 'medium',
          requiresApproval: true,
        },
        {
          id: 'rb1-3',
          title: 'Scale PgBouncer default_pool_size & reload config',
          description: 'Increase pool capacity from 80 to 140 on pgbouncer-payments deployment.',
          command: 'kubectl set env deployment/pgbouncer-payments DEFAULT_POOL_SIZE=140 -n production && kubectl rollout status deployment/pgbouncer-payments -n production',
          riskLevel: 'medium',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['PostgreSQL connection pool exhausted by long-running ledger transactions'],
      success_rate: 96,
      times_used: 18,
      avg_duration_mins: 14,
      updated_at: daysAgo(4),
    },
    {
      id: 'RB-02',
      title: 'Redis Sentinel Failover & Cache Stampede Protection',
      service: 'checkout-api',
      category: 'Cache',
      description: 'Verify Redis Sentinel quorum, restore primary connectivity, and prevent cold-cache database stampedes.',
      steps: [
        {
          id: 'rb2-1',
          title: 'Check Redis Sentinel quorum & primary master address',
          description: 'Verify Sentinel nodes agree on the active primary IP and port.',
          command: 'redis-cli -h redis-sentinel.internal -p 26379 sentinel get-master-addr-by-name mymaster',
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb2-2',
          title: 'Enable probabilistic early cache expiration jitter',
          description: 'Flip feature flag to enable single-flight request coalescing during cache warm-up.',
          command: 'curl -X PATCH https://config.internal/flags/cache-coalesce -d \'{"enabled": true, "ttlJitterPct": 20}\'',
          riskLevel: 'low',
          requiresApproval: true,
        },
        {
          id: 'rb2-3',
          title: 'Restart stale checkout-api connection pool workers',
          description: 'Perform rolling restart to drop half-open TCP sockets pointing at old Redis primary.',
          command: 'kubectl rollout restart deployment/checkout-api -n production',
          riskLevel: 'medium',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['Redis Sentinel split-brain & stale client DNS cache after node failover'],
      success_rate: 92,
      times_used: 12,
      avg_duration_mins: 18,
      updated_at: daysAgo(7),
    },
    {
      id: 'RB-03',
      title: 'Kubernetes Pod OOMKilled & Heap Stabilization',
      service: 'order-worker',
      category: 'Compute / Memory',
      description: 'Diagnostic capture and safe rollback/resource tuning for services hitting cgroup memory limits (Exit 137).',
      steps: [
        {
          id: 'rb3-1',
          title: 'Verify Exit Code 137 & container memory working set',
          description: 'Confirm OOMKilled termination reason and inspect memory growth curve.',
          command: 'kubectl describe pods -l app=order-worker -n production | grep -E "Reason:|Exit Code:|OOMKilled"',
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb3-2',
          title: 'Rollback canary or last deployment revision if regression confirmed',
          description: 'Revert deployment if memory leak started immediately after latest SHA rollout.',
          command: 'kubectl rollout undo deployment/order-worker -n production',
          riskLevel: 'high',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['Unbounded batch payload accumulation causing JVM/Node heap OOMKilled (Exit 137)'],
      success_rate: 94,
      times_used: 9,
      avg_duration_mins: 16,
      updated_at: daysAgo(2),
    },
    {
      id: 'RB-04',
      title: 'Auth Gateway JWKS Rotation & Token Cache Flush',
      service: 'auth-gateway',
      category: 'Authentication',
      description: 'Resolves 401/403 JWT signature verification failures caused by asymmetric signing key rotation lag.',
      steps: [
        {
          id: 'rb4-1',
          title: 'Compare active kid in IdP JWKS endpoint vs gateway cache',
          description: 'Check if gateway nodes are verifying against an expired signing key ID.',
          command: 'curl -sS https://idp.internal/.well-known/jwks.json | jq ".keys[].kid"',
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb4-2',
          title: 'Trigger JWKS cache invalidation across auth-gateway pods',
          description: 'Broadcast admin cache refresh endpoint without dropping active TCP sessions.',
          command: 'kubectl exec -n production deploy/auth-gateway -- curl -s -X POST localhost:9090/admin/jwks/refresh',
          riskLevel: 'low',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['Stale JWKS public key cache in auth-gateway following IdP key rotation'],
      success_rate: 98,
      times_used: 7,
      avg_duration_mins: 9,
      updated_at: daysAgo(11),
    },
    {
      id: 'RB-05',
      title: 'Kafka Consumer Lag & Rebalance Storm Mitigation',
      service: 'notification-service',
      category: 'Streaming',
      description: 'Stabilize consumer groups stuck in continuous rebalancing and drain partitioned message lag.',
      steps: [
        {
          id: 'rb5-1',
          title: 'Inspect partition lag and consumer member state',
          description: 'Identify stalled partitions and rebalance frequency.',
          command: 'kafka-consumer-groups.sh --bootstrap-server kafka.internal:9092 --describe --group notif-dispatch-cg',
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb5-2',
          title: 'Adjust max.poll.interval.ms and scale consumers to partition count',
          description: 'Prevent slow SMTP/webhook calls from triggering group coordinator eviction.',
          command: 'kubectl scale deployment/notification-service --replicas=12 -n production',
          riskLevel: 'medium',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['Downstream webhook latency triggered max.poll.interval.ms eviction rebalance storm'],
      success_rate: 89,
      times_used: 11,
      avg_duration_mins: 24,
      updated_at: daysAgo(9),
    },
    {
      id: 'RB-06',
      title: 'Edge Ingress TLS Certificate & mTLS Mesh Renewal',
      service: 'api-gateway',
      category: 'Security / TLS',
      description: 'Renew expired x509 certificates via cert-manager and reload Envoy ingress TLS secrets.',
      steps: [
        {
          id: 'rb6-1',
          title: 'Audit certificate expiration timestamps across edge ingress',
          description: 'Locate expired or non-renewed Certificate CRDs.',
          command: 'kubectl get certificates -A -o wide',
          riskLevel: 'low',
          requiresApproval: false,
        },
        {
          id: 'rb6-2',
          title: 'Force cert-manager renewal and verify Envoy SDS secret sync',
          description: 'Delete stale tls secret challenge and trigger automated ACME/Vault issuance.',
          command: 'cmctl renew api-gateway-tls -n ingress-system',
          riskLevel: 'medium',
          requiresApproval: true,
        },
      ],
      linked_root_causes: ['Expired x509 leaf TLS certificate due to failed cert-manager webhook renewal'],
      success_rate: 95,
      times_used: 6,
      avg_duration_mins: 12,
      updated_at: daysAgo(15),
    },
  ];

  const insertRunbook = db.prepare(`
    INSERT INTO runbooks (id, title, service, category, description, steps, linked_root_causes, success_rate, times_used, avg_duration_mins, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const rb of runbooks) {
    insertRunbook.run(
      rb.id,
      rb.title,
      rb.service,
      rb.category,
      rb.description,
      JSON.stringify(rb.steps),
      JSON.stringify(rb.linked_root_causes),
      rb.success_rate,
      rb.times_used,
      rb.avg_duration_mins,
      rb.updated_at
    );
  }

  // 3. Historical Resolved Incidents (Persistent Organizational Memory Seed)
  const historicalIncidents = [
    {
      id: 'INC-102',
      workspace: 'Payments & Checkout',
      title: 'Payment service returning HTTP 500 errors during flash sale',
      description: 'Spike in HTTP 500 responses across /v2/payments/authorize. HikariCP logs show connection acquisition timeouts after 30000ms.',
      error_logs: `2026-11-18T14:21:02Z ERROR [payment-service] HikariPool-1 - Connection is not available, request timed out after 30001ms.\n2026-11-18T14:21:03Z ERROR [payment-service] SQLTransientConnectionException: FATAL: remaining connection slots are reserved for non-replication superuser connections\n2026-11-18T14:21:04Z WARN  [api-gateway] HTTP 500 Internal Server Error upstream=payment-service latency=30012ms`,
      affected_service: 'payment-service',
      severity: 'critical',
      assigned_engineer: 'Elena Rostova',
      root_cause: 'PostgreSQL connection pool exhausted by long-running ledger reconciliation transactions holding idle-in-transaction locks.',
      resolution_summary: 'Terminated leaked idle-in-transaction PostgreSQL sessions and scaled PgBouncer default_pool_size from 80 to 140.',
      resolution_steps_tried: [
        { step: 'Restarted 2 payment-service pods', outcome: 'failed', notes: 'Pods immediately re-exhausted DB pool within 40s.' },
        { step: 'Killed idle-in-transaction PIDs > 5m in PostgreSQL', outcome: 'worked', notes: 'Pool wait queue drained within 12 seconds.' },
        { step: 'Increased PgBouncer default_pool_size to 140', outcome: 'worked', notes: 'Prevented recurrence during remaining traffic peak.' },
      ],
      resolution_minutes: 18,
      fix_successful: 1,
      linked_runbook_ids: ['RB-01'],
      created_at: daysAgo(29),
      resolved_at: daysAgo(29),
    },
    {
      id: 'INC-087',
      workspace: 'Payments & Checkout',
      title: 'Payment API timeout and HTTP 504 gateway errors on card capture',
      description: 'Upstream latency from payment-service exceeded 15s gateway timeout, causing 18% of checkout requests to fail with 504.',
      error_logs: `2026-10-28T09:11:40Z ERROR [api-gateway] upstream timed out (110: Connection timed out) while reading response header from upstream payment-service\n2026-10-28T09:11:42Z WARN  [payment-service] HTTP 504 Gateway Timeout from processor-proxy; retry attempt 3/3 failed\n2026-10-28T09:11:45Z ERROR [payment-service] HikariPool-1 - Pool stats (total=80, active=80, idle=0, waiting=142)`,
      affected_service: 'payment-service',
      severity: 'high',
      assigned_engineer: 'Marcus Vance',
      root_cause: 'Slow downstream card processor webhooks caused payment worker threads and DB connections to remain blocked until timeout.',
      resolution_summary: 'Enabled circuit breaker fallback on processor-proxy and shed retry storms while clearing blocked DB pool connections.',
      resolution_steps_tried: [
        { step: 'Disabled aggressive client retries on checkout-api', outcome: 'worked', notes: 'Cut incoming request amplification by 65%.' },
        { step: 'Applied RB-01 PgBouncer pool cleanup', outcome: 'worked', notes: 'Restored p99 latency from 16.4s to 210ms.' },
      ],
      resolution_minutes: 24,
      fix_successful: 1,
      linked_runbook_ids: ['RB-01'],
      created_at: daysAgo(45),
      resolved_at: daysAgo(45),
    },
    {
      id: 'INC-061',
      workspace: 'Payments & Checkout',
      title: 'Redis connection failure cascading into checkout HTTP 500s',
      description: 'Checkout-api pods throwing ECONNREFUSED on Redis port 6379 after ElastiCache maintenance failover.',
      error_logs: `2026-09-14T22:04:11Z ERROR [checkout-api] ReplyError: READONLY You can't write against a read only replica.\n2026-09-14T22:04:12Z ERROR [checkout-api] Redis connection to 10.24.18.9:6379 failed - ECONNREFUSED\n2026-09-14T22:04:14Z ERROR [checkout-api] HTTP 500 Internal Server Error on POST /api/cart/lock`,
      affected_service: 'checkout-api',
      severity: 'critical',
      assigned_engineer: 'Priya Nair',
      root_cause: 'Redis Sentinel failover promoted a new primary, but checkout-api cached stale DNS / TCP connections pointing to the demoted replica.',
      resolution_summary: 'Verified Sentinel primary address, enabled cache-coalescing jitter flag, and performed rolling restart of checkout-api.',
      resolution_steps_tried: [
        { step: 'Flushed local Redis client DNS cache via rolling pod restart', outcome: 'worked', notes: 'All pods reconnected to new Redis primary.' },
        { step: 'Enabled single-flight cache stampede protection', outcome: 'worked', notes: 'Protected PostgreSQL during cache warm-up.' },
      ],
      resolution_minutes: 15,
      fix_successful: 1,
      linked_runbook_ids: ['RB-02'],
      created_at: daysAgo(64),
      resolved_at: daysAgo(64),
    },
    {
      id: 'INC-129',
      workspace: 'Production — Core Platform',
      title: 'Order worker pods in CrashLoopBackOff with Exit Code 137',
      description: 'Fulfillment queue processing halted as 6 of 8 order-worker replicas restarted repeatedly with OOMKilled.',
      error_logs: `2026-12-03T16:40:18Z FATAL [order-worker] JavaScript heap out of memory - Allocation failed\n2026-12-03T16:40:19Z WARN  [kubelet] Container order-worker terminated: Reason=OOMKilled ExitCode=137\n2026-12-03T16:40:25Z ERROR [kubelet] Back-off restarting failed container order-worker in pod order-worker-7c9f8b`,
      affected_service: 'order-worker',
      severity: 'high',
      assigned_engineer: 'Devon Brooks',
      root_cause: 'Unbounded batch payload accumulation in v2.18.4 release caused Node heap to exceed 2Gi container memory limit (OOMKilled Exit 137).',
      resolution_summary: 'Rolled back order-worker to v2.18.3 and capped batch fetch size to 250 records per worker tick.',
      resolution_steps_tried: [
        { step: 'Increased pod memory limit from 2Gi to 3Gi', outcome: 'failed', notes: 'Delayed OOM by 12 minutes, leak still persisted.' },
        { step: 'Rolled back deployment order-worker to revision 41 (v2.18.3)', outcome: 'worked', notes: 'Memory stabilized at 640Mi across all replicas.' },
      ],
      resolution_minutes: 19,
      fix_successful: 1,
      linked_runbook_ids: ['RB-03'],
      created_at: daysAgo(14),
      resolved_at: daysAgo(14),
    },
    {
      id: 'INC-121',
      workspace: 'Production — Core Platform',
      title: 'Auth gateway returning 401 Unauthorized for valid user tokens',
      description: 'Following scheduled OIDC identity provider key rotation, 35% of authenticated API requests failed JWT validation.',
      error_logs: `2026-11-29T03:05:12Z ERROR [auth-gateway] JWTVerificationException: The Key ID (kid="rot-2026-12") was not found in cached JWKS store\n2026-11-29T03:05:13Z WARN  [api-gateway] Elevated 401 Unauthorized rate (34.8%) across /v2/* endpoints`,
      affected_service: 'auth-gateway',
      severity: 'critical',
      assigned_engineer: 'Sofia Chen',
      root_cause: 'Stale JWKS public key cache in auth-gateway pods ignored new signing key kid until 24h TTL expiry.',
      resolution_summary: 'Triggered immediate JWKS admin cache invalidation across auth-gateway replicas and reduced JWKS cache TTL to 5 minutes.',
      resolution_steps_tried: [
        { step: 'Executed POST /admin/jwks/refresh across auth-gateway pods', outcome: 'worked', notes: '401 rate dropped from 34.8% to 0.02% in 30 seconds.' },
      ],
      resolution_minutes: 8,
      fix_successful: 1,
      linked_runbook_ids: ['RB-04'],
      created_at: daysAgo(18),
      resolved_at: daysAgo(18),
    },
    {
      id: 'INC-114',
      workspace: 'Production — Core Platform',
      title: 'Notification service Kafka consumer lag exceeding 480k messages',
      description: 'Email and webhook notifications delayed by 25+ minutes due to continuous Kafka consumer group rebalances.',
      error_logs: `2026-11-24T11:18:04Z WARN  [notification-service] Consumer group notif-dispatch-cg revoking partitions for rebalance\n2026-11-24T11:18:09Z ERROR [notification-service] CommitFailedException: Offset commit cannot be completed since consumer is no longer part of active group (max.poll.interval.ms exceeded)`,
      affected_service: 'notification-service',
      severity: 'medium',
      assigned_engineer: 'Elena Rostova',
      root_cause: 'Slow downstream SMTP provider calls exceeded max.poll.interval.ms, causing Kafka coordinator to evict consumers in a rebalance loop.',
      resolution_summary: 'Scaled notification-service replicas to 12 to match partition count and bumped max.poll.interval.ms to 600s.',
      resolution_steps_tried: [
        { step: 'Scaled consumer replicas to 12 and tuned max.poll.interval.ms', outcome: 'worked', notes: 'Consumer lag drained completely in 14 minutes.' },
      ],
      resolution_minutes: 27,
      fix_successful: 1,
      linked_runbook_ids: ['RB-05'],
      created_at: daysAgo(23),
      resolved_at: daysAgo(23),
    },
    {
      id: 'INC-136',
      workspace: 'EU-West Infrastructure',
      title: 'Edge API gateway TLS handshake failures (x509 certificate expired)',
      description: 'EU-West ingress rejecting HTTPS traffic with ERR_CERT_DATE_INVALID after automated cert renewal webhook timed out.',
      error_logs: `2026-12-10T00:12:03Z ERROR [envoy-ingress] TLS handshake error from 198.51.100.42: remote error: tls: bad certificate (x509: certificate has expired)\n2026-12-10T00:12:05Z ERROR [cert-manager] failed to renew certificate api-gateway-tls: admission webhook timeout`,
      affected_service: 'api-gateway',
      severity: 'critical',
      assigned_engineer: 'Marcus Vance',
      root_cause: 'Expired x509 leaf TLS certificate on EU-West edge ingress due to cert-manager webhook renewal failure.',
      resolution_summary: 'Forced manual cert-manager renewal via cmctl and verified Envoy SDS secret propagation.',
      resolution_steps_tried: [
        { step: 'Renewed certificate with cmctl renew api-gateway-tls', outcome: 'worked', notes: 'TLS handshakes succeeded within 45 seconds.' },
      ],
      resolution_minutes: 11,
      fix_successful: 1,
      linked_runbook_ids: ['RB-06'],
      created_at: daysAgo(7),
      resolved_at: daysAgo(7),
    },
    {
      id: 'INC-095',
      workspace: 'EU-West Infrastructure',
      title: 'CoreDNS latency spike causing intermittent EAI_AGAIN across services',
      description: 'Microservices in EU-West experiencing sporadic DNS resolution timeouts for internal .cluster.local addresses.',
      error_logs: `2026-11-05T13:52:19Z ERROR [search-service] FetchError: request to http://inventory-api.production.svc.cluster.local failed, reason: getaddrinfo EAI_AGAIN\n2026-11-05T13:52:21Z WARN  [coredns] plugin/errors: 2 inventory-api.production.svc.cluster.local. A: i/o timeout`,
      affected_service: 'search-service',
      severity: 'high',
      assigned_engineer: 'Priya Nair',
      root_cause: 'CoreDNS pods hit CPU throttling and conntrack table saturation during horizontal autoscaling surge.',
      resolution_summary: 'Scaled CoreDNS replicas from 2 to 6 and enabled nodelocaldns caching daemonset.',
      resolution_steps_tried: [
        { step: 'Scaled kube-dns deployment to 6 replicas', outcome: 'worked', notes: 'DNS p99 dropped from 1800ms to 3ms.' },
      ],
      resolution_minutes: 21,
      fix_successful: 1,
      linked_runbook_ids: [],
      created_at: daysAgo(38),
      resolved_at: daysAgo(38),
    },
    {
      id: 'INC-082',
      workspace: 'Production — Core Platform',
      title: 'PostgreSQL deadlock storm in inventory reservation table',
      description: 'Concurrent checkout requests triggered SQLSTATE 40P01 deadlock errors during high-concurrency SKU allocation.',
      error_logs: `2026-10-19T19:33:10Z ERROR [inventory-service] PSQLException: ERROR: deadlock detected (SQLSTATE 40P01) Process 1842 waits for ShareLock on transaction 992140\n2026-10-19T19:33:11Z ERROR [checkout-api] HTTP 500 Internal Server Error during POST /v1/inventory/reserve`,
      affected_service: 'inventory-service',
      severity: 'high',
      assigned_engineer: 'Devon Brooks',
      root_cause: 'Multi-SKU reservation query locked inventory rows in unsorted order, causing circular row-lock deadlocks under concurrency.',
      resolution_summary: 'Deployed hotfix sorting SKU IDs deterministically before SELECT FOR UPDATE and cleared blocked lock queue.',
      resolution_steps_tried: [
        { step: 'Applied deterministic SKU sort hotfix v1.14.2', outcome: 'worked', notes: 'Zero deadlocks observed post-deploy.' },
      ],
      resolution_minutes: 34,
      fix_successful: 1,
      linked_runbook_ids: ['RB-01'],
      created_at: daysAgo(55),
      resolved_at: daysAgo(55),
    },
    {
      id: 'INC-074',
      workspace: 'Production — Core Platform',
      title: 'Search cluster disk pressure from unrotated debug audit logs',
      description: 'OpenSearch data node entered read-only mode (FORBIDDEN/12/index read-only) after volume hit 95% watermark.',
      error_logs: `2026-10-04T07:14:22Z ERROR [search-service] ClusterBlockException: index [catalog_v4] blocked by: [FORBIDDEN/12/index read-only / allow delete (api)]\n2026-10-04T07:14:23Z ERROR [node-exporter] ENOSPC: no space left on device /var/log/opensearch`,
      affected_service: 'search-service',
      severity: 'medium',
      assigned_engineer: 'Sofia Chen',
      root_cause: 'Debug-level slow query logging filled /var/log volume past 95% watermark, triggering OpenSearch disk flood stage.',
      resolution_summary: 'Purged rotated debug logs, lowered log level to WARN, and cleared cluster read-only block.',
      resolution_steps_tried: [
        { step: 'Purged old /var/log/opensearch/*.gz and reset read_only_allow_delete', outcome: 'worked', notes: 'Indexing resumed cleanly.' },
      ],
      resolution_minutes: 29,
      fix_successful: 1,
      linked_runbook_ids: [],
      created_at: daysAgo(70),
      resolved_at: daysAgo(70),
    },
  ];

  const insertIncident = db.prepare(`
    INSERT INTO incidents (
      id, workspace, title, description, error_logs, affected_service, severity, status,
      assigned_engineer, ai_status, confidence_score, detected_symptoms, ai_analysis,
      suspected_root_causes, recommended_solutions, similar_incidents, linked_runbook_ids,
      root_cause, resolution_summary, resolution_steps_tried, resolution_minutes,
      fix_successful, is_historical, embedding, created_at, updated_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTimeline = db.prepare(`
    INSERT INTO timeline_events (id, incident_id, timestamp, actor, actor_type, event_type, title, detail, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const h of historicalIncidents) {
    const text = `${h.title}\n${h.description}\n${h.affected_service}\n${h.error_logs}\n${h.root_cause}`;
    const emb = generateDeterministicEmbedding(text);
    insertIncident.run(
      h.id,
      h.workspace,
      h.title,
      h.description,
      h.error_logs,
      h.affected_service,
      h.severity,
      'resolved',
      h.assigned_engineer,
      'completed',
      94,
      JSON.stringify([h.severity === 'critical' ? 'Critical Service Impact' : 'Service Degradation']),
      JSON.stringify({
        summary: `Historical incident resolved in ${h.resolution_minutes}m. ${h.resolution_summary}`,
        reasoningTrace: ['Archived incident committed to ResolveIQ organizational memory.'],
        evidenceSummary: h.root_cause,
        modelUsed: 'ResolveIQ Memory Archive',
      }),
      JSON.stringify([{ cause: h.root_cause, probability: 98, evidence: 'Confirmed in Post-Incident Review', category: 'Confirmed' }]),
      JSON.stringify([]),
      JSON.stringify([]),
      JSON.stringify(h.linked_runbook_ids),
      h.root_cause,
      h.resolution_summary,
      JSON.stringify(h.resolution_steps_tried),
      h.resolution_minutes,
      h.fix_successful,
      1,
      JSON.stringify(emb),
      h.created_at,
      h.resolved_at,
      h.resolved_at
    );

    insertTimeline.run(
      uuidv4(),
      h.id,
      h.created_at,
      'System',
      'system',
      'created',
      'Incident ingested from alerting pipeline',
      `Detected anomaly on ${h.affected_service}`,
      '{}'
    );
    insertTimeline.run(
      uuidv4(),
      h.id,
      h.resolved_at,
      h.assigned_engineer,
      'engineer',
      'resolved',
      `Resolved in ${h.resolution_minutes}m & stored in Memory`,
      h.resolution_summary,
      '{}'
    );
  }

  // 4. Live Active Incidents (Investigated in real-time by ResolveIQ AI Engine)
  const liveIncidents = [
    {
      id: 'INC-148',
      workspace: 'Payments & Checkout',
      title: 'Payment service returning HTTP 500 errors on authorize endpoint',
      description:
        'Error rate on payment-service spiked from 0.1% to 14.8% over the last 6 minutes. Customers report checkout failures with HTTP 500 and DB pool acquisition timeouts.',
      error_logs: `2026-12-17T14:38:11Z ERROR [payment-service] HikariPool-1 - Connection is not available, request timed out after 30002ms.
2026-12-17T14:38:12Z ERROR [payment-service] SQLTransientConnectionException: remaining connection slots are reserved for superuser connections
2026-12-17T14:38:13Z ERROR [api-gateway] HTTP 500 Internal Server Error POST /v2/payments/authorize upstream=payment-service duration=30018ms
2026-12-17T14:38:15Z WARN  [payment-service] Active connections: 80/80, Waiting threads: 118`,
      affected_service: 'payment-service',
      severity: 'critical',
      status: 'investigating',
      assigned_engineer: 'Elena Rostova',
      created_at: hoursAgo(0.4),
    },
    {
      id: 'INC-147',
      workspace: 'Payments & Checkout',
      title: 'Checkout API Redis connection failure & elevated 502 responses',
      description:
        'Following automated ElastiCache node maintenance, checkout-api pods are logging ECONNREFUSED on port 6379 and falling back to slow database reads.',
      error_logs: `2026-12-17T13:45:09Z ERROR [checkout-api] Redis connection to 10.24.18.14:6379 failed - ECONNREFUSED
2026-12-17T13:45:11Z ERROR [checkout-api] ReplyError: READONLY You can't write against a read only replica.
2026-12-17T13:45:14Z WARN  [api-gateway] HTTP 502 Bad Gateway on /api/v1/checkout/session`,
      affected_service: 'checkout-api',
      severity: 'high',
      status: 'open',
      assigned_engineer: 'Priya Nair',
      created_at: hoursAgo(1.2),
    },
    {
      id: 'INC-146',
      workspace: 'Production — Core Platform',
      title: 'Order worker CrashLoopBackOff (OOMKilled Exit Code 137)',
      description:
        'Three order-worker pods entered CrashLoopBackOff 15 minutes after release v2.21.0 rolled out. Heap memory climbs linearly until container termination.',
      error_logs: `2026-12-17T12:12:44Z FATAL [order-worker] Reached heap limit Allocation failed - JavaScript heap out of memory
2026-12-17T12:12:45Z WARN  [kubelet] Container order-worker terminated: Reason=OOMKilled ExitCode=137
2026-12-17T12:12:51Z ERROR [kubelet] Back-off restarting failed container order-worker`,
      affected_service: 'order-worker',
      severity: 'high',
      status: 'mitigated',
      assigned_engineer: 'Devon Brooks',
      created_at: hoursAgo(2.8),
    },
    {
      id: 'INC-145',
      workspace: 'Production — Core Platform',
      title: 'Auth gateway intermittent 401 Unauthorized after key rotation',
      description:
        'Approximately 18% of token validation calls on auth-gateway-eu are rejecting valid bearer tokens with unknown kid errors.',
      error_logs: `2026-12-17T10:30:02Z ERROR [auth-gateway] JWTVerificationException: Key ID (kid="rot-2026-12b") not found in local JWKS cache
2026-12-17T10:30:04Z WARN  [api-gateway] 401 Unauthorized spike detected on /v2/orders`,
      affected_service: 'auth-gateway',
      severity: 'medium',
      status: 'investigating',
      assigned_engineer: 'Sofia Chen',
      created_at: hoursAgo(4.5),
    },
  ];

  for (const inc of liveIncidents) {
    const analysis = await analyzeIncident({
      incidentId: inc.id,
      title: inc.title,
      description: inc.description,
      errorLogs: inc.error_logs,
      affectedService: inc.affected_service,
      severity: inc.severity,
    });

    // Mark first recommendation accepted on mitigated incident for realism
    if (inc.status === 'mitigated' && analysis.recommendedSolutions[0]) {
      analysis.recommendedSolutions[0].status = 'accepted';
    }

    insertIncident.run(
      inc.id,
      inc.workspace,
      inc.title,
      inc.description,
      inc.error_logs,
      inc.affected_service,
      inc.severity,
      inc.status,
      inc.assigned_engineer,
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
      inc.created_at,
      inc.created_at,
      null
    );

    const createdMs = new Date(inc.created_at).getTime();
    insertTimeline.run(
      uuidv4(),
      inc.id,
      new Date(createdMs).toISOString(),
      'System',
      'system',
      'created',
      'Incident triggered via telemetry alert',
      `${inc.severity.toUpperCase()} alert received for ${inc.affected_service}`,
      '{}'
    );
    insertTimeline.run(
      uuidv4(),
      inc.id,
      new Date(createdMs + 4000).toISOString(),
      'ResolveIQ Agent',
      'ai',
      'symptom_detected',
      `Extracted ${analysis.detectedSymptoms.length} log symptom signature(s)`,
      analysis.detectedSymptoms.join(' • '),
      '{}'
    );
    if (analysis.similarIncidents[0]) {
      insertTimeline.run(
        uuidv4(),
        inc.id,
        new Date(createdMs + 9000).toISOString(),
        'ResolveIQ Agent',
        'ai',
        'memory_retrieved',
        `Matched historical incident ${analysis.similarIncidents[0].incidentId} (${analysis.similarIncidents[0].similarity}% similarity)`,
        `Prior root cause: ${analysis.similarIncidents[0].rootCause}`,
        '{}'
      );
    }
    insertTimeline.run(
      uuidv4(),
      inc.id,
      new Date(createdMs + 14000).toISOString(),
      'ResolveIQ Agent',
      'ai',
      'analysis_completed',
      `AI investigation complete (${analysis.confidenceScore}% confidence)`,
      `Generated ${analysis.recommendedSolutions.length} human-gated recommendations and linked ${analysis.linkedRunbookIds.length} runbook(s).`,
      '{}'
    );
    if (inc.status === 'mitigated') {
      insertTimeline.run(
        uuidv4(),
        inc.id,
        new Date(createdMs + 900000).toISOString(),
        inc.assigned_engineer,
        'engineer',
        'recommendation_accepted',
        'Approved AI mitigation recommendation',
        analysis.recommendedSolutions[0]?.action || 'Applied rollback mitigation',
        '{}'
      );
    }
  }

  // 5. Post-Mortems
  const postMortems = [
    {
      id: 'PM-01',
      incident_id: 'INC-102',
      title: 'Flash Sale Payment Service 500 Outage (DB Pool Exhaustion)',
      service: 'payment-service',
      severity: 'critical',
      author: 'Elena Rostova',
      summary:
        'During peak flash-sale traffic, long-running ledger reconciliation queries held PostgreSQL connections idle-in-transaction, exhausting PgBouncer and HikariCP pools for 18 minutes.',
      root_cause:
        'PostgreSQL connection pool exhausted by unindexed ledger reconciliation job holding idle-in-transaction locks.',
      what_worked: [
        'PgBouncer query diagnostics pinpointed orphaned PIDs within 3 minutes.',
        'Scaling PgBouncer pool_size from 80 to 140 immediately restored checkout throughput.',
      ],
      what_failed: [
        'Initial pod restarts wasted 6 minutes and worsened connection churn.',
        'Reconciliation cron shared the same OLTP pool as payment authorization.',
      ],
      action_items: [
        { id: 'ai-1', task: 'Move ledger reconciliation jobs to dedicated read-replica pool', owner: 'Elena Rostova', status: 'done' },
        { id: 'ai-2', task: 'Enforce idle_in_transaction_session_timeout = 30s in PostgreSQL', owner: 'Marcus Vance', status: 'done' },
      ],
      lessons_learned:
        'Never restart stateless API pods when HikariPool exhaustion is accompanied by active superuser slot errors — inspect pg_stat_activity first.',
      committed_to_memory: 1,
      created_at: daysAgo(28),
    },
    {
      id: 'PM-02',
      incident_id: 'INC-061',
      title: 'Checkout Redis Failover & Cache Stampede Incident',
      service: 'checkout-api',
      severity: 'critical',
      author: 'Priya Nair',
      summary:
        'An automated Redis maintenance failover left checkout-api workers holding stale TCP sockets to the demoted read-only replica.',
      root_cause:
        'Redis client library did not invalidate cached Sentinel topology upon READONLY error.',
      what_worked: [
        'Rolling pod restart forced fresh Sentinel discovery.',
        'Single-flight cache coalescing flag prevented PostgreSQL overload.',
      ],
      what_failed: [
        'Alerting fired on 500 rate 4 minutes after first READONLY error log.',
      ],
      action_items: [
        { id: 'ai-3', task: 'Enable reconnectOnError for Redis READONLY responses', owner: 'Priya Nair', status: 'done' },
      ],
      lessons_learned:
        'Treat Redis READONLY errors as immediate Sentinel topology drift and enable cache-coalesce jitter before restarting pods.',
      committed_to_memory: 1,
      created_at: daysAgo(63),
    },
    {
      id: 'PM-03',
      incident_id: 'INC-129',
      title: 'Order Worker OOMKilled CrashLoop After v2.18.4 Rollout',
      service: 'order-worker',
      severity: 'high',
      author: 'Devon Brooks',
      summary:
        'Release v2.18.4 introduced unbounded in-memory buffering for bulk fulfillment payloads, causing pods to hit 2Gi cgroup limits.',
      root_cause:
        'Unbounded batch payload accumulation causing OOMKilled (Exit 137).',
      what_worked: [
        'Rollback to revision 41 stabilized memory within 3 minutes.',
      ],
      what_failed: [
        'Bumping memory limit to 3Gi only delayed OOM by 12 minutes.',
      ],
      action_items: [
        { id: 'ai-4', task: 'Add stream chunking & heap limit canary gate in CI', owner: 'Devon Brooks', status: 'in_progress' },
      ],
      lessons_learned:
        'When OOMKilled correlates within 30 minutes of a deployment, prefer immediate rollback over vertical memory limit bumps.',
      committed_to_memory: 1,
      created_at: daysAgo(13),
    },
    {
      id: 'PM-04',
      incident_id: 'INC-136',
      title: 'EU-West Edge TLS Certificate Expiration',
      service: 'api-gateway',
      severity: 'critical',
      author: 'Marcus Vance',
      summary:
        'EU-West edge ingress rejected TLS handshakes for 11 minutes after cert-manager renewal webhook timed out silently.',
      root_cause:
        'Expired x509 leaf TLS certificate due to failed cert-manager webhook renewal.',
      what_worked: [
        'cmctl renew restored valid TLS certificate in under 60 seconds.',
      ],
      what_failed: [
        'No alert fired when certificate validity dropped below 7 days.',
      ],
      action_items: [
        { id: 'ai-5', task: 'Add Prometheus blackbox probe alert for cert_expiry < 14d', owner: 'Marcus Vance', status: 'done' },
      ],
      lessons_learned:
        'Monitor cert-manager renewal readiness separately from edge TLS availability.',
      committed_to_memory: 1,
      created_at: daysAgo(6),
    },
  ];

  const insertPM = db.prepare(`
    INSERT INTO post_mortems (
      id, incident_id, title, service, severity, author, summary, root_cause,
      what_worked, what_failed, action_items, lessons_learned, committed_to_memory, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const pm of postMortems) {
    insertPM.run(
      pm.id,
      pm.incident_id,
      pm.title,
      pm.service,
      pm.severity,
      pm.author,
      pm.summary,
      pm.root_cause,
      JSON.stringify(pm.what_worked),
      JSON.stringify(pm.what_failed),
      JSON.stringify(pm.action_items),
      pm.lessons_learned,
      pm.committed_to_memory,
      pm.created_at
    );
  }
}
