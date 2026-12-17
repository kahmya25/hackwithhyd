import { getDb } from '../db/database.js';

const DOMAIN_CONCEPTS: Array<{ weight: number; patterns: RegExp }> = [
  { weight: 2.2, patterns: /\b(500|internal server error|http_500|5xx)\b/i },
  { weight: 2.2, patterns: /\b(502|503|504|bad gateway|gateway timeout|service unavailable)\b/i },
  { weight: 2.3, patterns: /\b(timeout|timed out|etimedout|deadline exceeded|read timeout)\b/i },
  { weight: 2.6, patterns: /\b(pool|hikari|pgbouncer|connection pool|max_connections|exhausted|too many clients|acquire)\b/i },
  { weight: 2.4, patterns: /\b(deadlock|lock wait|serialization failure|40001|40p01|row lock)\b/i },
  { weight: 2.5, patterns: /\b(redis|elasticache|cache miss|eviction|sentinel|econnrefused.*6379)\b/i },
  { weight: 2.5, patterns: /\b(oom|oomkilled|out of memory|heap|gc overhead|memory leak|exit code 137)\b/i },
  { weight: 2.2, patterns: /\b(cpu|throttl|high load|saturation|thread starvation|event loop)\b/i },
  { weight: 2.4, patterns: /\b(crashloopbackoff|pod|kubernetes|k8s|kubelet|evicted|liveness probe)\b/i },
  { weight: 2.4, patterns: /\b(dns|coredns|nxdomain|eai_again|name resolution|servfail)\b/i },
  { weight: 2.5, patterns: /\b(tls|ssl|certificate|x509|expired|handshake|mtls)\b/i },
  { weight: 2.4, patterns: /\b(kafka|consumer lag|rebalance|broker|offset|partition|dlq)\b/i },
  { weight: 2.2, patterns: /\b(429|rate limit|throttled|quota exceeded|backoff)\b/i },
  { weight: 2.4, patterns: /\b(jwt|oauth|401|403|unauthorized|token expired|jwks|signature)\b/i },
  { weight: 2.3, patterns: /\b(disk|enospc|no space left|iops|volume|wal full|storage)\b/i },
  { weight: 2.1, patterns: /\b(deploy|rollout|canary|migration|schema|rollback|release)\b/i },
  { weight: 2.2, patterns: /\b(circuit breaker|open circuit|fallback|bulkhead|retry storm)\b/i },
  { weight: 2.2, patterns: /\b(econnrefused|econnreset|broken pipe|connection reset|socket hang up)\b/i },
  { weight: 2.0, patterns: /\b(payment|stripe|checkout|ledger|billing|charge)\b/i },
  { weight: 2.0, patterns: /\b(auth|identity|session|login|sso)\b/i },
  { weight: 2.0, patterns: /\b(gateway|ingress|envoy|nginx|proxy|upstream)\b/i },
  { weight: 2.0, patterns: /\b(postgres|postgresql|mysql|rds|database|sql|query)\b/i },
  { weight: 2.0, patterns: /\b(order|inventory|fulfillment|cart)\b/i },
  { weight: 2.0, patterns: /\b(notification|webhook|email|smtp|push)\b/i },
  { weight: 1.9, patterns: /\b(latency|p99|p95|slow query|degraded)\b/i },
  { weight: 1.9, patterns: /\b(elasticsearch|opensearch|search|index|shard)\b/i },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'are', 'was',
  'were', 'been', 'have', 'has', 'had', 'not', 'but', 'all', 'can', 'when',
  'after', 'before', 'during', 'error', 'warn', 'info', 'service', 'system',
]);

function fnv1aHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function generateDeterministicEmbedding(text: string): number[] {
  const conceptDims = 48;
  const hashDims = 128;
  const vec = new Array<number>(conceptDims + hashDims).fill(0);

  // 1. Domain semantic concept projection
  DOMAIN_CONCEPTS.forEach((concept, idx) => {
    const matches = text.match(new RegExp(concept.patterns.source, 'gi'));
    if (matches && matches.length > 0) {
      const slot = idx % conceptDims;
      vec[slot] += concept.weight * (1 + Math.log1p(matches.length));
    }
  });

  // 2. Token + bigram feature hashing
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9_.:/-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const h = fnv1aHash(tok);
    const slot = conceptDims + (h % hashDims);
    const sign = (h & 1) === 0 ? 1 : -1;
    const isTechnical = /\d|_|\./.test(tok) ? 1.35 : 1.0;
    vec[slot] += sign * isTechnical;

    if (i < tokens.length - 1) {
      const bigram = `${tok}_${tokens[i + 1]}`;
      const bh = fnv1aHash(bigram);
      const bSlot = conceptDims + (bh % hashDims);
      const bSign = (bh & 1) === 0 ? 1 : -1;
      vec[bSlot] += bSign * 0.85;
    }
  }

  return normalizeVector(vec);
}

export function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) {
    norm += vec[i] * vec[i];
  }
  norm = Math.sqrt(norm);
  if (norm === 0) return vec;
  return vec.map((v) => Number((v / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  if (denom === 0) return 0;
  return Math.max(0, Math.min(1, dot / denom));
}

export function getSettingValue(key: string, fallback = ''): string {
  try {
    const db = getDb();
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : fallback;
  } catch {
    return fallback;
  }
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const provider = getSettingValue('ai_provider', process.env.AI_PROVIDER || 'deterministic');
  const apiKey = getSettingValue('ai_api_key', process.env.AI_API_KEY || '');
  const baseUrl = getSettingValue('ai_base_url', process.env.AI_BASE_URL || 'https://api.openai.com/v1');
  const model = getSettingValue('ai_embedding_model', process.env.AI_EMBEDDING_MODEL || 'text-embedding-3-small');

  if ((provider === 'openai' || provider === 'custom') && apiKey) {
    try {
      const response = await fetch(`${baseUrl.replace(/\/$/, '')}/embeddings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          input: text.slice(0, 6000),
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.ok) {
        const data = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
        const emb = data.data?.[0]?.embedding;
        if (Array.isArray(emb) && emb.length > 0) {
          return normalizeVector(emb);
        }
      }
    } catch {
      // Fall back gracefully to deterministic local embeddings
    }
  }

  return generateDeterministicEmbedding(text);
}
