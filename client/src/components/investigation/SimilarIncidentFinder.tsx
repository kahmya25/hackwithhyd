import { useEffect, useState } from 'react';
import {
  Search,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  BookOpen,
  Cpu,
  Layers,
  Terminal,
  ArrowRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident, SimilarIncidentMatch } from '@/types';
import { Badge, Button, Card, Input, Textarea } from '@/components/ui/primitives';
import { cn, formatDateShort, getSeverityStyle } from '@/lib/utils';

const QUICK_PROBES = [
  {
    label: 'Payment HTTP 500 + HikariPool',
    title: 'Payment service returning HTTP 500 errors',
    service: 'payment-service',
    logs: 'ERROR HikariPool-1 - Connection is not available, request timed out after 30001ms. HTTP 500 Internal Server Error',
  },
  {
    label: 'Redis ECONNREFUSED 6379',
    title: 'Checkout API failing with Redis connection refused',
    service: 'checkout-api',
    logs: 'ERROR Redis connection to 10.24.18.14:6379 failed - ECONNREFUSED ReplyError: READONLY',
  },
  {
    label: 'Pod OOMKilled Exit 137',
    title: 'Order worker CrashLoopBackOff OOMKilled',
    service: 'order-worker',
    logs: 'FATAL JavaScript heap out of memory Reason=OOMKilled ExitCode=137',
  },
];

export function SimilarIncidentFinder({
  activeIncident,
  onSelectRunbook,
}: {
  activeIncident?: Incident | null;
  onSelectRunbook?: (rbId: string) => void;
}) {
  const [mode, setMode] = useState<'incident' | 'custom'>(activeIncident ? 'incident' : 'custom');
  const [queryTitle, setQueryTitle] = useState(
    activeIncident?.title || 'Payment service returning HTTP 500 errors.'
  );
  const [queryService, setQueryService] = useState(activeIncident?.affectedService || 'payment-service');
  const [queryLogs, setQueryLogs] = useState(
    activeIncident?.errorLogs || 'HikariPool-1 - Connection is not available, HTTP 500 Internal Server Error'
  );
  const [matches, setMatches] = useState<SimilarIncidentMatch[]>(
    activeIncident?.similarIncidents || []
  );
  const [selectedMatch, setSelectedMatch] = useState<SimilarIncidentMatch | null>(
    activeIncident?.similarIncidents?.[0] || null
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (activeIncident) {
      setMode('incident');
      setQueryTitle(activeIncident.title);
      setQueryService(activeIncident.affectedService);
      setQueryLogs(activeIncident.errorLogs);
      if (activeIncident.similarIncidents?.length) {
        setMatches(activeIncident.similarIncidents);
        setSelectedMatch(activeIncident.similarIncidents[0]);
      } else {
        runIncidentSearch(activeIncident.id);
      }
    }
  }, [activeIncident?.id]);

  async function runIncidentSearch(incidentId: string) {
    setLoading(true);
    try {
      const res = await api.findSimilarIncidents({ incidentId, limit: 6 });
      setMatches(res.matches);
      setSelectedMatch(res.matches[0] || null);
    } finally {
      setLoading(false);
    }
  }

  async function runCustomSearch(override?: { title: string; service: string; logs: string }) {
    setLoading(true);
    try {
      const t = override ? override.title : queryTitle;
      const s = override ? override.service : queryService;
      const l = override ? override.logs : queryLogs;
      const res = await api.findSimilarIncidents({
        title: t,
        description: t,
        errorLogs: l,
        affectedService: s,
        limit: 6,
      });
      setMatches(res.matches);
      setSelectedMatch(res.matches[0] || null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Search & Query Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              Similar Incident Memory Finder
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Retrieves historical incidents using semantic embeddings, log signature overlap, and service topology.
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#070C17] p-1">
            {activeIncident && (
              <button
                onClick={() => {
                  setMode('incident');
                  runIncidentSearch(activeIncident.id);
                }}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  mode === 'incident'
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                Current ({activeIncident.id})
              </button>
            )}
            <button
              onClick={() => setMode('custom')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                mode === 'custom'
                  ? 'bg-cyan-500/15 text-cyan-300'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              Custom Pattern Probe
            </button>
          </div>
        </div>

        {mode === 'custom' && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-500">Quick probes:</span>
              {QUICK_PROBES.map((probe) => (
                <button
                  key={probe.label}
                  onClick={() => {
                    setQueryTitle(probe.title);
                    setQueryService(probe.service);
                    setQueryLogs(probe.logs);
                    runCustomSearch(probe);
                  }}
                  className="rounded-md border border-slate-800 bg-[#070C17] px-2 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 transition-colors"
                >
                  {probe.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Symptom / Incident Description
                </label>
                <Input
                  value={queryTitle}
                  onChange={(e) => setQueryTitle(e.target.value)}
                  placeholder="e.g. Payment service returning HTTP 500 errors"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Affected Service
                </label>
                <Input
                  value={queryService}
                  onChange={(e) => setQueryService(e.target.value)}
                  placeholder="e.g. payment-service"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Error Logs / Stack Trace Snippet
              </label>
              <Textarea
                rows={2}
                value={queryLogs}
                onChange={(e) => setQueryLogs(e.target.value)}
                className="font-mono text-xs"
                placeholder="Paste log lines or exception signatures..."
              />
            </div>

            <div className="flex justify-end">
              <Button onClick={() => runCustomSearch()} disabled={loading}>
                <Search className="h-3.5 w-3.5" />
                {loading ? 'Searching Vector Memory...' : 'Search Historical Memory'}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Split View: Matches List + Selected Historical Detail */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Ranked Matches */}
        <div className="space-y-2.5 lg:col-span-5">
          {loading ? (
            <Card className="p-8 text-center text-xs text-slate-400">
              Computing cosine similarity & log pattern scores...
            </Card>
          ) : matches.length === 0 ? (
            <Card className="p-8 text-center text-xs text-slate-500">
              No matching historical incidents found.
            </Card>
          ) : (
            matches.map((m) => {
              const active = selectedMatch?.incidentId === m.incidentId;
              return (
                <button
                  key={m.incidentId}
                  onClick={() => setSelectedMatch(m)}
                  className={cn(
                    'w-full rounded-xl border p-3.5 text-left transition-all',
                    active
                      ? 'border-cyan-500/50 bg-cyan-500/10 shadow-glow-cyan'
                      : 'border-slate-800/80 bg-[#0B1222]/90 hover:border-slate-700'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-cyan-400">
                        {m.incidentId}
                      </span>
                      <Badge className={getSeverityStyle(m.severity)}>{m.severity}</Badge>
                    </div>
                    <span className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                      {m.similarity}% match
                    </span>
                  </div>

                  <p className="mt-1.5 text-xs font-medium text-slate-100 line-clamp-2">
                    {m.title}
                  </p>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 text-[10px]">
                    <div className="rounded bg-[#070C17] px-2 py-1">
                      <div className="text-slate-500">Semantic</div>
                      <div className="font-mono font-semibold text-slate-200">{m.semanticScore}%</div>
                    </div>
                    <div className="rounded bg-[#070C17] px-2 py-1">
                      <div className="text-slate-500">Log Pattern</div>
                      <div className="font-mono font-semibold text-slate-200">{m.logPatternScore}%</div>
                    </div>
                    <div className="rounded bg-[#070C17] px-2 py-1">
                      <div className="text-slate-500">Service</div>
                      <div className="font-mono font-semibold text-slate-200">{m.serviceScore}%</div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Historical Incident Detail Inspector */}
        <div className="lg:col-span-7">
          {selectedMatch ? (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-cyan-400">
                      {selectedMatch.incidentId}
                    </span>
                    <Badge className={getSeverityStyle(selectedMatch.severity)}>
                      {selectedMatch.severity}
                    </Badge>
                    <Badge
                      className={
                        selectedMatch.wasSuccessful
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-red-500/15 text-red-300 border-red-500/30'
                      }
                    >
                      {selectedMatch.wasSuccessful ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> Fix Verified Successful
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3 w-3" /> Partial / Unverified
                        </>
                      )}
                    </Badge>
                  </div>
                  <h4 className="mt-1.5 text-base font-semibold text-white">
                    {selectedMatch.title}
                  </h4>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-blue-400" />
                      {selectedMatch.affectedService}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-cyan-400" />
                      Resolved in {selectedMatch.resolutionMinutes}m
                    </span>
                    <span>Recorded {formatDateShort(selectedMatch.createdAt)}</span>
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    Similarity
                  </div>
                  <div className="font-mono text-2xl font-bold text-cyan-400">
                    {selectedMatch.similarity}%
                  </div>
                </div>
              </div>

              {/* Root Cause */}
              <div className="rounded-lg border border-slate-800 bg-[#070C17] p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  <Cpu className="h-3.5 w-3.5" />
                  Confirmed Root Cause
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                  {selectedMatch.rootCause}
                </p>
              </div>

              {/* Resolution */}
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified Resolution
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                  {selectedMatch.resolutionSummary}
                </p>
              </div>

              {/* Investigation Steps Tried */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Terminal className="h-3.5 w-3.5 text-blue-400" />
                  Historical Investigation Steps (Worked vs Failed)
                </div>
                <div className="space-y-2">
                  {selectedMatch.resolutionStepsTried.length === 0 ? (
                    <p className="text-xs text-slate-500">No granular step log recorded.</p>
                  ) : (
                    selectedMatch.resolutionStepsTried.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-[#070C17]/70 p-2.5"
                      >
                        {st.outcome === 'worked' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-200">{st.step}</span>
                            <span
                              className={cn(
                                'text-[10px] font-mono uppercase',
                                st.outcome === 'worked' ? 'text-emerald-400' : 'text-red-400'
                              )}
                            >
                              {st.outcome}
                            </span>
                          </div>
                          {st.notes && (
                            <p className="mt-0.5 text-[11px] text-slate-400">{st.notes}</p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Linked Runbook */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Associated Runbooks:</span>
                  {selectedMatch.linkedRunbookIds.length === 0 ? (
                    <span className="text-slate-500">None linked</span>
                  ) : (
                    selectedMatch.linkedRunbookIds.map((rbId) => (
                      <button
                        key={rbId}
                        onClick={() => onSelectRunbook?.(rbId)}
                        className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20"
                      >
                        {rbId}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            </Card>
          ) : (
            <Card className="flex h-full min-h-[300px] items-center justify-center p-8 text-xs text-slate-500">
              Select a historical match to inspect its root cause, resolution steps, and runbook.
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
