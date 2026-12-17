import { useEffect, useState } from 'react';
import {
  Settings,
  ShieldCheck,
  Sparkles,
  Database,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { SettingsConfig } from '@/types';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';

export function SettingsPage() {
  const [config, setConfig] = useState<SettingsConfig | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.getSettings().then(setConfig);
  }, []);

  if (!config) {
    return <Card className="p-12 text-center text-xs text-slate-400">Loading settings...</Card>;
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await api.updateSettings({
        aiProvider: config.aiProvider,
        aiBaseUrl: config.aiBaseUrl,
        aiModel: config.aiModel,
        aiEmbeddingModel: config.aiEmbeddingModel,
        similarityThreshold: config.similarityThreshold,
        qdrantUrl: config.qdrantUrl,
        chromaUrl: config.chromaUrl,
        ...(apiKeyInput.trim() ? { aiApiKey: apiKeyInput.trim() } : {}),
      });
      setConfig(updated);
      setApiKeyInput('');
      setStatusMsg({ ok: true, text: 'Configuration saved securely on backend (API keys never exposed to browser).' });
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestAI() {
    setTesting(true);
    try {
      const res = await api.testAI();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setTesting(false);
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    try {
      const res = await api.resetDemo();
      setStatusMsg({ ok: res.ok, text: res.message });
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
          <Settings className="h-5 w-5 text-slate-300" />
          Platform & AI Engine Settings
        </h1>
        <p className="text-xs text-slate-400">
          Configure external LLM/Embedding providers, similarity thresholds, and safety guardrails.
        </p>
      </div>

      {statusMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            statusMsg.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          }`}
        >
          {statusMsg.ok ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        {/* AI Provider */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">AI & Embedding Provider</h2>
            </div>
            <Badge className="bg-cyan-500/10 text-cyan-300 border-cyan-500/30">
              Deterministic Fallback Always Enabled
            </Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Provider Mode</label>
              <select
                value={config.aiProvider}
                onChange={(e) =>
                  setConfig({ ...config, aiProvider: e.target.value as SettingsConfig['aiProvider'] })
                }
                className="h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-3 text-xs text-slate-100"
              >
                <option value="deterministic">Deterministic Local Engine (Zero API Key)</option>
                <option value="openai">OpenAI (GPT-4o / Embeddings)</option>
                <option value="gemini">Google Gemini</option>
                <option value="custom">Custom OpenAI-Compatible Endpoint</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Model Name</label>
              <Input
                value={config.aiModel}
                onChange={(e) => setConfig({ ...config, aiModel: e.target.value })}
                placeholder="gpt-4o-mini or gemini-2.0-flash"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                API Base URL (OpenAI / Custom)
              </label>
              <Input
                value={config.aiBaseUrl}
                onChange={(e) => setConfig({ ...config, aiBaseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Backend API Key {config.hasApiKey && <span className="text-emerald-400">({config.maskedApiKey})</span>}
              </label>
              <Input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={config.hasApiKey ? 'Enter new key to replace stored key' : 'Optional — leave blank for deterministic mode'}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex-1 min-w-[220px]">
              <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Memory Similarity Match Threshold</span>
                <span className="font-mono text-cyan-400">{config.similarityThreshold}%</span>
              </label>
              <input
                type="range"
                min={40}
                max={90}
                value={config.similarityThreshold}
                onChange={(e) =>
                  setConfig({ ...config, similarityThreshold: Number(e.target.value) })
                }
                className="w-full accent-cyan-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" onClick={handleTestAI} disabled={testing}>
                {testing ? 'Testing...' : 'Test AI Connection'}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Configuration'}
              </Button>
            </div>
          </div>
        </Card>

        {/* Human-in-the-Loop Safety Policy */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">Safety & Execution Guardrails</h2>
            </div>
            <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
              Enforced Policy
            </Badge>
          </div>
          <p className="text-xs leading-relaxed text-slate-400">
            ResolveIQ never auto-executes destructive production commands (restarts, rollbacks, connection terminations, or scaling mutations). All medium/high-risk actions remain strictly gated behind explicit SRE approval.
          </p>
        </Card>

        {/* Vector Store & Demo Reset */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">Persistent Memory Store</h2>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#070C17] p-3.5">
            <div>
              <div className="text-xs font-medium text-slate-200">
                Built-in SQLite Vector & Graph Store Active
              </div>
              <div className="text-[11px] text-slate-400">
                Resetting restores the curated enterprise demo incidents, runbooks, and post-mortems.
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={handleResetDemo} disabled={resetting}>
              <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              {resetting ? 'Resetting...' : 'Reset Demo Dataset'}
            </Button>
          </div>
        </Card>
      </form>
    </div>
  );
}
