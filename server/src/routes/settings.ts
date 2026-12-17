import { Router } from 'express';
import { getDb } from '../db/database.js';
import { seedDatabaseIfEmpty } from '../db/seed.js';

const router = Router();

function maskSecret(secret: string): string {
  if (!secret || secret.length < 8) return secret ? '••••••••' : '';
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

function getAllSettings(): Record<string, string> {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

router.get('/', (_req, res) => {
  const s = getAllSettings();
  const rawKey = s.ai_api_key || process.env.AI_API_KEY || '';
  res.json({
    aiProvider: s.ai_provider || 'deterministic',
    aiBaseUrl: s.ai_base_url || 'https://api.openai.com/v1',
    aiModel: s.ai_model || 'gpt-4o-mini',
    aiEmbeddingModel: s.ai_embedding_model || 'text-embedding-3-small',
    hasApiKey: Boolean(rawKey),
    maskedApiKey: maskSecret(rawKey),
    similarityThreshold: Number(s.similarity_threshold || 65),
    requireHumanApproval: s.require_human_approval !== 'false',
    qdrantUrl: s.qdrant_url || '',
    chromaUrl: s.chroma_url || '',
  });
});

router.put('/', (req, res) => {
  const db = getDb();
  const {
    aiProvider,
    aiBaseUrl,
    aiModel,
    aiEmbeddingModel,
    aiApiKey,
    similarityThreshold,
    qdrantUrl,
    chromaUrl,
  } = req.body as Record<string, unknown>;

  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

  if (typeof aiProvider === 'string') upsert.run('ai_provider', aiProvider);
  if (typeof aiBaseUrl === 'string') upsert.run('ai_base_url', aiBaseUrl);
  if (typeof aiModel === 'string') upsert.run('ai_model', aiModel);
  if (typeof aiEmbeddingModel === 'string') upsert.run('ai_embedding_model', aiEmbeddingModel);
  if (typeof aiApiKey === 'string' && aiApiKey.trim() !== '' && !aiApiKey.includes('••••')) {
    upsert.run('ai_api_key', aiApiKey.trim());
  }
  if (similarityThreshold !== undefined) upsert.run('similarity_threshold', String(similarityThreshold));
  if (typeof qdrantUrl === 'string') upsert.run('qdrant_url', qdrantUrl);
  if (typeof chromaUrl === 'string') upsert.run('chroma_url', chromaUrl);
  // Enforce human approval safety policy server-side
  upsert.run('require_human_approval', 'true');

  const updated = getAllSettings();
  const rawKey = updated.ai_api_key || '';
  res.json({
    ok: true,
    aiProvider: updated.ai_provider,
    aiBaseUrl: updated.ai_base_url,
    aiModel: updated.ai_model,
    aiEmbeddingModel: updated.ai_embedding_model,
    hasApiKey: Boolean(rawKey),
    maskedApiKey: maskSecret(rawKey),
    similarityThreshold: Number(updated.similarity_threshold || 65),
    requireHumanApproval: true,
  });
});

router.post('/test-ai', async (_req, res) => {
  const s = getAllSettings();
  const provider = s.ai_provider || 'deterministic';
  const apiKey = s.ai_api_key || '';

  if (provider === 'deterministic' || !apiKey) {
    res.json({
      ok: true,
      mode: 'deterministic',
      message: 'Deterministic Memory & Semantic Vector Engine is active and ready (0ms latency, no external API key required).',
    });
    return;
  }

  try {
    if (provider === 'gemini') {
      const model = s.ai_model?.startsWith('gemini') ? s.ai_model : 'gemini-2.0-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }] }),
          signal: AbortSignal.timeout(8000),
        }
      );
      res.json({
        ok: resp.ok,
        mode: provider,
        message: resp.ok ? `Connected to Gemini (${model}) successfully.` : `Provider returned HTTP ${resp.status}. Deterministic fallback remains active.`,
      });
      return;
    }

    const baseUrl = (s.ai_base_url || 'https://api.openai.com/v1').replace(/\/$/, '');
    const resp = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    res.json({
      ok: resp.ok,
      mode: provider,
      message: resp.ok ? `Connected to ${provider} endpoint successfully.` : `Provider returned HTTP ${resp.status}. Deterministic fallback remains active.`,
    });
  } catch (err) {
    res.json({
      ok: false,
      mode: 'deterministic-fallback',
      message: `Connection check failed (${err instanceof Error ? err.message : 'network error'}). Deterministic fallback remains active.`,
    });
  }
});

router.post('/reset-demo', async (_req, res) => {
  await seedDatabaseIfEmpty(true);
  res.json({ ok: true, message: 'ResolveIQ memory knowledge base reset to enterprise demo dataset.' });
});

export default router;
