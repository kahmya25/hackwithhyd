import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/database.js';
import { generateEmbedding, getSettingValue } from './embeddings.js';
import { findSimilarIncidents, SimilarIncidentMatch } from './similarity.js';

export interface SuspectedRootCause {
  cause: string;
  probability: number;
  evidence: string;
  category: string;
}

export interface RecommendedSolution {
  id: string;
  action: string;
  supportingIncidentId: string;
  supportingIncidentTitle: string;
  whyItWorks: string;
  confidence: number;
  riskLevel: 'low' | 'medium' | 'high';
  status: 'pending' | 'accepted' | 'rejected' | 'completed';
  feedback?: string;
  commandPreview?: string;
  completedAt?: string;
}

export interface AIAnalysisResult {
  detectedSymptoms: string[];
  aiAnalysis: {
    summary: string;
    reasoningTrace: string[];
    evidenceSummary: string;
    modelUsed: string;
  };
  suspectedRootCauses: SuspectedRootCause[];
  recommendedSolutions: RecommendedSolution[];
  similarIncidents: SimilarIncidentMatch[];
  linkedRunbookIds: string[];
  confidenceScore: number;
  embedding: number[];
}

interface SymptomRule {
  label: string;
  pattern: RegExp;
  category: string;
  defaultCause: string;
  defaultAction: string;
  whyItWorks: string;
  riskLevel: 'low' | 'medium' | 'high';
  commandPreview: string;
}

const SYMPTOM_RULES: SymptomRule[] = [
  {
    label: 'HTTP 500 Internal Server Error Spike',
    pattern: /\b(500|internal server error|5xx)\b/i,
    category: 'Availability',
    defaultCause: 'Unhandled upstream dependency failure or exhausted runtime resource pool',
    defaultAction: 'Inspect downstream connection pool metrics and enable graceful circuit breaker fallback',
    whyItWorks: 'Prevents cascading thread starvation across request workers while isolating the degraded dependency.',
    riskLevel: 'low',
    commandPreview: 'kubectl logs -l app=$SERVICE --tail=200 | grep -E "500|Exception|Pool"',
  },
  {
    label: 'Database Connection Pool Exhaustion',
    pattern: /\b(hikari|pgbouncer|pool|max_connections|too many clients|acquire|connection.*exhausted)\b/i,
    category: 'Database',
    defaultCause: 'PostgreSQL / PgBouncer connection pool saturation caused by long-running transactions or connection leaks',
    defaultAction: 'Inspect idle-in-transaction queries, terminate leaked sessions, and temporarily scale PgBouncer pool_size',
    whyItWorks: 'Releases held backend connections immediately and restores connection acquisition latency under peak load.',
    riskLevel: 'medium',
    commandPreview: "psql -c \"SELECT pid, state, now() - query_start AS duration, query FROM pg_stat_activity WHERE state != 'idle' ORDER BY duration DESC LIMIT 15;\"",
  },
  {
    label: 'Upstream Gateway Timeout (502/504)',
    pattern: /\b(502|503|504|gateway timeout|bad gateway|etimedout|deadline exceeded)\b/i,
    category: 'Networking',
    defaultCause: 'Upstream microservice response latency exceeding ingress/gateway timeout threshold',
    defaultAction: 'Check upstream pod saturation, verify keep-alive alignment, and shed non-critical retry traffic',
    whyItWorks: 'Eliminates retry storms that amplify load on already-slow upstream instances.',
    riskLevel: 'medium',
    commandPreview: 'kubectl top pods -n production && curl -sS localhost:15000/stats/prometheus | grep upstream_rq_504',
  },
  {
    label: 'Redis / Cache Connection Failure',
    pattern: /\b(redis|elasticache|econnrefused.*6379|sentinel|cache miss|eviction)\b/i,
    category: 'Cache',
    defaultCause: 'Redis primary failover lag or maxmemory eviction storm forcing cold reads onto primary database',
    defaultAction: 'Verify Redis Sentinel primary election state and enable read-through circuit breaker jitter',
    whyItWorks: 'Stabilizes cache client reconnects and protects the primary database from thundering-herd queries.',
    riskLevel: 'medium',
    commandPreview: 'redis-cli -h $REDIS_HOST info replication && redis-cli -h $REDIS_HOST info memory | grep used_memory_human',
  },
  {
    label: 'Container OOMKilled (Exit Code 137)',
    pattern: /\b(oom|oomkilled|out of memory|exit code 137|heap|gc overhead)\b/i,
    category: 'Compute / Memory',
    defaultCause: 'Unbounded in-memory payload buffering or memory leak exceeding container cgroup memory limit',
    defaultAction: 'Capture heap snapshot from affected replica, roll back recent memory-heavy release, or raise pod memory limit',
    whyItWorks: 'Stops CrashLoopBackOff restarts and stabilizes pod scheduling while preserving diagnostic heap evidence.',
    riskLevel: 'high',
    commandPreview: 'kubectl describe pod -l app=$SERVICE | grep -A 6 "Last State" && kubectl rollout history deployment/$SERVICE',
  },
  {
    label: 'TLS / x509 Certificate Expiration',
    pattern: /\b(tls|ssl|x509|cert_has_expired|certificate.*expired|handshake)\b/i,
    category: 'Security / TLS',
    defaultCause: 'Expired leaf or intermediate TLS certificate on ingress controller or internal mTLS mesh',
    defaultAction: 'Trigger cert-manager certificate renewal and verify ingress secret reload across edge nodes',
    whyItWorks: 'Restores valid TLS trust chain for all incoming client and service-to-service handshakes.',
    riskLevel: 'medium',
    commandPreview: 'kubectl get certificates -A && openssl s_client -connect $HOST:443 -servername $HOST </dev/null 2>/dev/null | openssl x509 -noout -dates',
  },
  {
    label: 'Kafka Consumer Lag & Rebalance Storm',
    pattern: /\b(kafka|consumer lag|rebalance|offset|partition|dlq)\b/i,
    category: 'Streaming',
    defaultCause: 'Slow downstream sink or max.poll.interval.ms exceeded triggering continuous consumer group rebalances',
    defaultAction: 'Pause non-critical topic consumers, increase max.poll.interval.ms, and scale consumer replicas to partition count',
    whyItWorks: 'Breaks the rebalance loop so consumers can drain accumulated partition lag steadily.',
    riskLevel: 'medium',
    commandPreview: 'kafka-consumer-groups.sh --bootstrap-server $KAFKA_BROKERS --describe --group $CONSUMER_GROUP',
  },
  {
    label: 'JWT / JWKS Auth Validation Failure',
    pattern: /\b(jwt|jwks|401|403|unauthorized|signature|token expired|oauth)\b/i,
    category: 'Authentication',
    defaultCause: 'Key rotation mismatch or stale JWKS public key cache across API gateway verification nodes',
    defaultAction: 'Flush JWKS key cache on gateway instances and validate active kid alignment with identity provider',
    whyItWorks: 'Forces immediate fetch of rotated signing keys without invalidating legitimate user sessions.',
    riskLevel: 'low',
    commandPreview: 'curl -sS https://auth.internal/.well-known/jwks.json | jq ".keys[].kid"',
  },
  {
    label: 'DNS Resolution Failure (CoreDNS / NXDOMAIN)',
    pattern: /\b(dns|coredns|nxdomain|eai_again|servfail|name resolution)\b/i,
    category: 'Networking / DNS',
    defaultCause: 'CoreDNS pod saturation or conntrack table exhaustion causing intermittent DNS lookup timeouts',
    defaultAction: 'Inspect CoreDNS pod CPU/error metrics and scale CoreDNS deployment with nodelocaldns cache check',
    whyItWorks: 'Reduces DNS lookup latency and eliminates spurious EAI_AGAIN failures across all microservices.',
    riskLevel: 'medium',
    commandPreview: 'kubectl -n kube-system top pods -l k8s-app=kube-dns && kubectl -n kube-system logs -l k8s-app=kube-dns --tail=100',
  },
  {
    label: 'Disk Pressure / WAL Storage Saturation',
    pattern: /\b(enospc|no space left|disk|wal full|iops|volume)\b/i,
    category: 'Storage',
    defaultCause: 'Unbounded WAL segments or unrotated debug logs filling persistent volume',
    defaultAction: 'Clean archived log segments safely and expand PVC storage quota after verifying replication slot health',
    whyItWorks: 'Restores write capability to database/broker volumes and clears node DiskPressure taints.',
    riskLevel: 'high',
    commandPreview: 'df -h && du -sh /var/log/* | sort -rh | head -n 10',
  },
];

export function extractSymptoms(title: string, description: string, errorLogs: string): string[] {
  const combined = `${title}\n${description}\n${errorLogs}`;
  const found: string[] = [];
  for (const rule of SYMPTOM_RULES) {
    if (rule.pattern.test(combined)) {
      found.push(rule.label);
    }
  }
  if (found.length === 0) {
    found.push('Elevated Service Error Rate', 'Anomalous Latency / Degradation');
  }
  return found.slice(0, 6);
}

interface RunbookRow {
  id: string;
  title: string;
  service: string;
  category: string;
  description: string;
  steps: string;
  linked_root_causes: string;
  success_rate: number;
}

function findRelevantRunbooks(
  affectedService: string,
  symptoms: string[],
  similarIncidents: SimilarIncidentMatch[]
): RunbookRow[] {
  const db = getDb();
  const allRunbooks = db.prepare('SELECT * FROM runbooks').all() as unknown as RunbookRow[];
  const linkedFromSimilar = new Set<string>();
  for (const sim of similarIncidents) {
    for (const id of sim.linkedRunbookIds) linkedFromSimilar.add(id);
  }

  const svcLower = affectedService.toLowerCase();
  const symText = symptoms.join(' ').toLowerCase();

  const ranked = allRunbooks.map((rb) => {
    let score = 0;
    if (linkedFromSimilar.has(rb.id)) score += 50;
    if (rb.service.toLowerCase() === svcLower) score += 35;
    else if (svcLower.includes(rb.service.toLowerCase().split('-')[0])) score += 15;

    const rbText = `${rb.title} ${rb.category} ${rb.description} ${rb.linked_root_causes}`.toLowerCase();
    for (const word of symText.split(/\s+/)) {
      if (word.length >= 4 && rbText.includes(word)) score += 8;
    }
    return { rb, score };
  });

  ranked.sort((a, b) => b.score - a.score);
  return ranked.filter((r) => r.score > 10).slice(0, 3).map((r) => r.rb);
}

async function tryExternalLLMAnalysis(params: {
  title: string;
  description: string;
  errorLogs: string;
  affectedService: string;
  severity: string;
  similarIncidents: SimilarIncidentMatch[];
  symptoms: string[];
}): Promise<Partial<AIAnalysisResult> & { modelUsed?: string } | null> {
  const provider = getSettingValue('ai_provider', process.env.AI_PROVIDER || 'deterministic');
  const apiKey = getSettingValue('ai_api_key', process.env.AI_API_KEY || '');
  const baseUrl = getSettingValue('ai_base_url', process.env.AI_BASE_URL || 'https://api.openai.com/v1');
  const model = getSettingValue('ai_model', process.env.AI_MODEL || 'gpt-4o-mini');

  if (!apiKey || provider === 'deterministic') return null;

  const systemPrompt = `You are ResolveIQ, an enterprise SRE incident intelligence engine with persistent organizational memory.
Analyze the incoming incident using the retrieved historical incidents as evidence. Never suggest auto-executing destructive commands; every action requires human approval.
Return strict JSON with keys:
- summary (string)
- reasoningTrace (string[], 3-5 concise steps)
- suspectedRootCauses (array of { cause, probability (0-100), evidence, category })
- recommendedSolutions (array of { action, supportingIncidentId, supportingIncidentTitle, whyItWorks, confidence (0-100), riskLevel ("low"|"medium"|"high"), commandPreview })`;

  const userPrompt = JSON.stringify({
    incident: {
      title: params.title,
      service: params.affectedService,
      severity: params.severity,
      description: params.description,
      errorLogs: params.errorLogs.slice(0, 2000),
      detectedSymptoms: params.symptoms,
    },
    historicalMatches: params.similarIncidents.slice(0, 3).map((m) => ({
      id: m.incidentId,
      title: m.title,
      similarity: m.similarity,
      rootCause: m.rootCause,
      resolutionSummary: m.resolutionSummary,
      wasSuccessful: m.wasSuccessful,
    })),
  });

  try {
    if (provider === 'gemini') {
      const geminiModel = model.startsWith('gemini') ? model : 'gemini-2.0-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!resp.ok) return null;
      const json = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return null;
      const parsed = JSON.parse(text);
      return {
        aiAnalysis: {
          summary: parsed.summary,
          reasoningTrace: parsed.reasoningTrace || [],
          evidenceSummary: `Synthesized from ${params.similarIncidents.length} historical memory matches via ${geminiModel}.`,
          modelUsed: `Gemini (${geminiModel})`,
        },
        suspectedRootCauses: parsed.suspectedRootCauses,
        recommendedSolutions: (parsed.recommendedSolutions || []).map((s: RecommendedSolution) => ({
          ...s,
          id: uuidv4(),
          status: 'pending',
        })),
        modelUsed: geminiModel,
      };
    }

    // OpenAI / OpenAI-compatible
    const resp = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    return {
      aiAnalysis: {
        summary: parsed.summary,
        reasoningTrace: parsed.reasoningTrace || [],
        evidenceSummary: `Synthesized from ${params.similarIncidents.length} historical memory matches via ${model}.`,
        modelUsed: `${provider.toUpperCase()} (${model})`,
      },
      suspectedRootCauses: parsed.suspectedRootCauses,
      recommendedSolutions: (parsed.recommendedSolutions || []).map((s: RecommendedSolution) => ({
        ...s,
        id: uuidv4(),
        status: 'pending',
      })),
      modelUsed: model,
    };
  } catch {
    return null;
  }
}

export async function analyzeIncident(params: {
  incidentId?: string;
  title: string;
  description: string;
  errorLogs: string;
  affectedService: string;
  severity: string;
}): Promise<AIAnalysisResult> {
  const combinedText = `${params.title}\n${params.description}\n${params.affectedService}\n${params.errorLogs}`;
  const embedding = await generateEmbedding(combinedText);
  const detectedSymptoms = extractSymptoms(params.title, params.description, params.errorLogs);

  const similarIncidents = await findSimilarIncidents({
    excludeIncidentId: params.incidentId,
    title: params.title,
    description: params.description,
    errorLogs: params.errorLogs,
    affectedService: params.affectedService,
    embedding,
    limit: 5,
  });

  const relevantRunbooks = findRelevantRunbooks(params.affectedService, detectedSymptoms, similarIncidents);
  const linkedRunbookIds = relevantRunbooks.map((r) => r.id);

  // Attempt live external LLM if configured, else deterministic intelligence
  const llmResult = await tryExternalLLMAnalysis({
    ...params,
    similarIncidents,
    symptoms: detectedSymptoms,
  });

  const topMatch = similarIncidents[0];
  const secondMatch = similarIncidents[1];

  const matchedRules = SYMPTOM_RULES.filter((r) => r.pattern.test(combinedText));

  // Build deterministic suspected root causes grounded in retrieved historical memory
  const suspectedRootCauses: SuspectedRootCause[] = llmResult?.suspectedRootCauses?.length
    ? llmResult.suspectedRootCauses
    : [];

  if (suspectedRootCauses.length === 0) {
    if (topMatch && topMatch.similarity >= 65) {
      suspectedRootCauses.push({
        cause: topMatch.rootCause,
        probability: Math.min(94, Math.max(68, topMatch.similarity - 2)),
        evidence: `Matches ${topMatch.incidentId} (${topMatch.similarity}% similarity) across log signatures & ${topMatch.affectedService} topology.`,
        category: matchedRules[0]?.category || 'Historical Pattern Match',
      });
    }
    if (matchedRules[0] && (!topMatch || matchedRules[0].defaultCause !== topMatch.rootCause)) {
      suspectedRootCauses.push({
        cause: matchedRules[0].defaultCause,
        probability: topMatch ? Math.max(45, Math.min(78, topMatch.similarity - 14)) : 74,
        evidence: `Detected symptom signature "${matchedRules[0].label}" directly in error logs.`,
        category: matchedRules[0].category,
      });
    }
    if (secondMatch && secondMatch.rootCause !== suspectedRootCauses[0]?.cause) {
      suspectedRootCauses.push({
        cause: secondMatch.rootCause,
        probability: Math.max(24, Math.min(62, secondMatch.similarity - 18)),
        evidence: `Secondary correlation with ${secondMatch.incidentId} (${secondMatch.similarity}% similarity).`,
        category: 'Secondary Correlation',
      });
    }
    if (suspectedRootCauses.length === 0) {
      suspectedRootCauses.push({
        cause: 'Transient downstream dependency degradation or recent deployment regression',
        probability: 64,
        evidence: `Correlated from ${params.affectedService} telemetry and baseline incident patterns.`,
        category: 'Infrastructure',
      });
    }
  }

  // Build recommended solutions with explicit historical backing & risk classification
  const recommendedSolutions: RecommendedSolution[] = llmResult?.recommendedSolutions?.length
    ? llmResult.recommendedSolutions
    : [];

  if (recommendedSolutions.length === 0) {
    if (topMatch) {
      const firstRule = matchedRules[0];
      recommendedSolutions.push({
        id: uuidv4(),
        action: topMatch.resolutionSummary,
        supportingIncidentId: topMatch.incidentId,
        supportingIncidentTitle: topMatch.title,
        whyItWorks: `${topMatch.incidentId} exhibited ${topMatch.similarity}% multi-signal similarity (${topMatch.logPatternScore}% log match) and resolved in ${topMatch.resolutionMinutes}m using this approach.`,
        confidence: Math.min(95, Math.max(66, topMatch.similarity)),
        riskLevel: firstRule?.riskLevel || 'medium',
        status: 'pending',
        commandPreview: firstRule?.commandPreview || `resolveiq verify --service ${params.affectedService} --dry-run`,
      });
    }

    for (const rule of matchedRules.slice(0, 2)) {
      const alreadyCovers = recommendedSolutions.some(
        (s) => s.action.toLowerCase() === rule.defaultAction.toLowerCase()
      );
      if (!alreadyCovers) {
        const support = secondMatch || topMatch;
        recommendedSolutions.push({
          id: uuidv4(),
          action: rule.defaultAction,
          supportingIncidentId: support ? support.incidentId : 'MEM-BASE',
          supportingIncidentTitle: support ? support.title : 'Baseline SRE Playbook',
          whyItWorks: rule.whyItWorks,
          confidence: support ? Math.max(58, support.similarity - 8) : 72,
          riskLevel: rule.riskLevel,
          status: 'pending',
          commandPreview: rule.commandPreview.replace(/\$SERVICE/g, params.affectedService),
        });
      }
    }

    if (relevantRunbooks[0]) {
      recommendedSolutions.push({
        id: uuidv4(),
        action: `Execute verified checklist in Runbook ${relevantRunbooks[0].id}: ${relevantRunbooks[0].title}`,
        supportingIncidentId: topMatch ? topMatch.incidentId : relevantRunbooks[0].id,
        supportingIncidentTitle: topMatch ? topMatch.title : relevantRunbooks[0].title,
        whyItWorks: `Runbook ${relevantRunbooks[0].id} maintains a ${relevantRunbooks[0].success_rate}% historical resolution rate for ${relevantRunbooks[0].service}.`,
        confidence: Math.min(92, relevantRunbooks[0].success_rate),
        riskLevel: 'low',
        status: 'pending',
        commandPreview: `# Human-guided runbook execution: ${relevantRunbooks[0].id} (${relevantRunbooks[0].title})`,
      });
    }
  }

  const topSim = topMatch?.similarity ?? 55;
  const confidenceScore = Math.min(
    97,
    Math.max(48, Math.round(topSim * 0.65 + (matchedRules.length > 0 ? 22 : 12) + (relevantRunbooks.length > 0 ? 10 : 4)))
  );

  const aiAnalysis = llmResult?.aiAnalysis || {
    summary: topMatch
      ? `ResolveIQ detected ${detectedSymptoms.length} active failure signature(s) in ${params.affectedService}. Semantic memory retrieval matched ${topMatch.incidentId} (${topMatch.similarity}% similarity), where ${topMatch.rootCause.toLowerCase()} was resolved in ${topMatch.resolutionMinutes} minutes.`
      : `ResolveIQ analyzed ${params.affectedService} telemetry and identified ${detectedSymptoms.join(', ')}. Review the ranked hypotheses and approve a low-risk diagnostic step below.`,
    reasoningTrace: [
      `Parsed error logs & extracted ${detectedSymptoms.length} symptom vector(s): ${detectedSymptoms.slice(0, 3).join(', ')}.`,
      `Queried persistent incident memory (${similarIncidents.length} candidate matches ranked by cosine + log signature + service topology).`,
      topMatch
        ? `Strongest historical precedent: ${topMatch.incidentId} (${topMatch.similarity}% similarity, ${topMatch.wasSuccessful ? 'verified fix' : 'partial mitigation'}).`
        : 'No high-confidence precedent above 80%; synthesized guidance from domain SRE rules.',
      `Linked ${linkedRunbookIds.length} verified runbook(s) with human-approval safety gating enforced.`,
    ],
    evidenceSummary: topMatch
      ? `${topMatch.similarity}% semantic & log overlap with ${topMatch.incidentId}; ${relevantRunbooks.length} matching runbooks linked.`
      : `Diagnostic pattern match across ${matchedRules.length} SRE signature rule(s).`,
    modelUsed: 'ResolveIQ Deterministic Memory Engine v2.4 (Local)',
  };

  return {
    detectedSymptoms,
    aiAnalysis,
    suspectedRootCauses,
    recommendedSolutions,
    similarIncidents,
    linkedRunbookIds,
    confidenceScore,
    embedding,
  };
}
