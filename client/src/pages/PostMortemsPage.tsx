import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Sparkles,
  CheckCircle2,
  XCircle,
  Database,
  ArrowUpRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident, PostMortem } from '@/types';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { cn, formatDateShort, getSeverityStyle } from '@/lib/utils';

export function PostMortemsPage() {
  const navigate = useNavigate();
  const [postMortems, setPostMortems] = useState<PostMortem[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [generating, setGenerating] = useState(false);

  async function load() {
    const [pms, incs] = await Promise.all([api.getPostMortems(), api.getIncidents()]);
    setPostMortems(pms);
    setIncidents(incs);
    if (!selectedId && incs[0]) setSelectedId(incs[0].id);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleGenerate() {
    if (!selectedId) return;
    setGenerating(true);
    try {
      await api.generatePostMortem(selectedId);
      await load();
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleCommit(id: string) {
    await api.toggleCommitPostMortem(id);
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
            <FileText className="h-5 w-5 text-violet-400" />
            Blameless Post-Mortems & Organizational Learning
          </h1>
          <p className="text-xs text-slate-400">
            Post-mortems committed to memory directly power future root-cause and resolution recommendations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B1222] px-3 text-xs text-slate-200"
          >
            {incidents.map((i) => (
              <option key={i.id} value={i.id}>
                {i.id} — {i.title.slice(0, 40)}
              </option>
            ))}
          </select>
          <Button onClick={handleGenerate} disabled={generating || !selectedId}>
            <Sparkles className="h-3.5 w-3.5" />
            {generating ? 'Drafting...' : 'Generate AI Post-Mortem'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {postMortems.map((pm) => (
          <Card key={pm.id} className="p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-violet-400">{pm.id}</span>
                  <button
                    onClick={() => navigate(`/dashboard/investigation/${pm.incidentId}`)}
                    className="inline-flex items-center gap-1 font-mono text-xs text-cyan-400 hover:underline"
                  >
                    {pm.incidentId} <ArrowUpRight className="h-3 w-3" />
                  </button>
                  <Badge className={getSeverityStyle(pm.severity)}>{pm.severity}</Badge>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-white">{pm.title}</h3>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {pm.service} • Author: {pm.author} • {formatDateShort(pm.createdAt)}
                </div>
              </div>

              <button
                onClick={() => handleToggleCommit(pm.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  pm.committedToMemory
                    ? 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300'
                    : 'border-slate-700 bg-slate-800 text-slate-400'
                )}
              >
                <Database className="h-3.5 w-3.5" />
                {pm.committedToMemory ? 'Synced in Memory' : 'Commit to Memory'}
              </button>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">{pm.summary}</p>

            <div className="rounded-lg border border-slate-800 bg-[#070C17] p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                Root Cause
              </div>
              <p className="mt-1 text-xs text-slate-200">{pm.rootCause}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> What Worked
                </div>
                <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                  {pm.whatWorked.map((w, idx) => (
                    <li key={idx}>• {w}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3">
                <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-red-400">
                  <XCircle className="h-3 w-3" /> What Failed / Friction
                </div>
                <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                  {pm.whatFailed.length === 0 ? (
                    <li className="text-slate-500">• No ineffective steps logged</li>
                  ) : (
                    pm.whatFailed.map((f, idx) => <li key={idx}>• {f}</li>)
                  )}
                </ul>
              </div>
            </div>

            <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                Key Lesson Encoded in ResolveIQ Memory
              </div>
              <p className="mt-1 text-xs text-slate-200">{pm.lessonsLearned}</p>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
