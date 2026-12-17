import { useState } from 'react';
import {
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Check,
  Terminal,
  Cpu,
  BookOpenCheck,
  Clock,
  RefreshCw,
  Send,
  History,
  UserCheck,
  AlertOctagon,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident, RecommendedSolution } from '@/types';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  Input,
  Textarea,
} from '@/components/ui/primitives';
import {
  cn,
  formatRelativeTime,
  getRiskStyle,
  getSeverityStyle,
  getStatusStyle,
} from '@/lib/utils';
import { InvestigationTimeline } from './InvestigationTimeline';

export function InvestigationWorkspace({
  incident,
  onUpdated,
  onOpenSimilarTab,
  onNavigateRunbook,
}: {
  incident: Incident;
  onUpdated: (updated: Incident) => void;
  onOpenSimilarTab: () => void;
  onNavigateRunbook?: (rbId: string) => void;
}) {
  const [noteInput, setNoteInput] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [actingRecId, setActingRecId] = useState<string | null>(null);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [resolveOpen, setResolveOpen] = useState(false);

  const [rootCauseInput, setRootCauseInput] = useState(
    incident.rootCause || incident.suspectedRootCauses[0]?.cause || ''
  );
  const [resolutionInput, setResolutionInput] = useState(
    incident.resolutionSummary ||
      incident.recommendedSolutions.find((s) => s.status === 'accepted' || s.status === 'completed')
        ?.action ||
      incident.recommendedSolutions[0]?.action ||
      ''
  );
  const [fixWorked, setFixWorked] = useState(true);
  const [createPM, setCreatePM] = useState(true);
  const [resolving, setResolving] = useState(false);

  async function refreshIncident() {
    const fresh = await api.getIncident(incident.id);
    onUpdated(fresh);
  }

  async function handleRecAction(
    rec: RecommendedSolution,
    action: 'accepted' | 'rejected' | 'completed'
  ) {
    setActingRecId(rec.id);
    try {
      await api.actOnRecommendation(incident.id, rec.id, { action });
      await refreshIncident();
    } finally {
      setActingRecId(null);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setSubmittingNote(true);
    try {
      await api.addNote(incident.id, noteInput.trim());
      setNoteInput('');
      await refreshIncident();
    } finally {
      setSubmittingNote(false);
    }
  }

  async function handleRerunAI() {
    setRerunning(true);
    try {
      await api.reinvestigateIncident(incident.id);
      await refreshIncident();
    } finally {
      setRerunning(false);
    }
  }

  async function handleResolveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rootCauseInput.trim() || !resolutionInput.trim()) return;
    setResolving(true);
    try {
      await api.resolveIncident(incident.id, {
        rootCause: rootCauseInput.trim(),
        resolutionSummary: resolutionInput.trim(),
        fixSuccessful: fixWorked,
        createPostMortem: createPM,
      });
      setResolveOpen(false);
      await refreshIncident();
    } finally {
      setResolving(false);
    }
  }

  const confidenceColor =
    incident.confidenceScore >= 85
      ? 'text-cyan-300'
      : incident.confidenceScore >= 65
      ? 'text-blue-300'
      : 'text-amber-300';

  return (
    <div className="space-y-4">
      {/* 1. Incident Overview Header Card */}
      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                {incident.id}
              </span>
              <Badge className={getSeverityStyle(incident.severity)}>
                {incident.severity.toUpperCase()}
              </Badge>
              <Badge className={getStatusStyle(incident.status)}>
                {incident.status.toUpperCase()}
              </Badge>
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-[#070C17] px-2 py-0.5 text-[11px] text-slate-300">
                <Layers className="h-3 w-3 text-blue-400" />
                {incident.affectedService}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                {incident.assignedEngineer}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {formatRelativeTime(incident.createdAt)}
              </span>
            </div>

            <h2 className="text-lg font-semibold text-white leading-snug">{incident.title}</h2>
            <p className="text-xs leading-relaxed text-slate-300">{incident.description}</p>
          </div>

          {/* 9. Confidence Score & Primary Controls */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 px-4 py-2.5 text-center">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400/90">
                AI Confidence
              </div>
              <div className={cn('font-mono text-2xl font-bold leading-tight', confidenceColor)}>
                {incident.confidenceScore}%
              </div>
              <div className="text-[10px] text-slate-400">
                {incident.similarIncidents.length} memory match(es)
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRerunAI}
                disabled={rerunning}
              >
                <RefreshCw className={cn('h-3.5 w-3.5', rerunning && 'animate-spin')} />
                {rerunning ? 'Analyzing...' : 'Re-run AI Analysis'}
              </Button>
              {incident.status !== 'resolved' ? (
                <Button
                  variant="success"
                  size="sm"
                  onClick={() => {
                    setRootCauseInput(incident.suspectedRootCauses[0]?.cause || '');
                    setResolutionInput(
                      incident.recommendedSolutions.find((r) => r.status !== 'rejected')?.action || ''
                    );
                    setResolveOpen(true);
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Incident Resolved
                </Button>
              ) : (
                <Badge className="justify-center bg-emerald-500/15 text-emerald-300 border-emerald-500/30 py-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Committed to Memory
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* 3. Detected Symptoms */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Detected Symptoms:
          </span>
          {incident.detectedSymptoms.map((sym) => (
            <span
              key={sym}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200"
            >
              <AlertOctagon className="h-3 w-3 text-amber-400" />
              {sym}
            </span>
          ))}
        </div>
      </Card>

      {/* Main 2-Column Workbench */}
      <div className="grid gap-4 xl:grid-cols-12">
        {/* Left / Primary Investigation Column (7 cols) */}
        <div className="space-y-4 xl:col-span-7">
          {/* 4. AI-Generated Analysis */}
          <div className="surface-ai rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-white">ResolveIQ AI Analysis</h3>
                  <p className="text-[10px] font-mono text-cyan-300/80">
                    {incident.aiAnalysis?.modelUsed || 'ResolveIQ Memory Engine'}
                  </p>
                </div>
              </div>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-0.5 text-[10px] font-medium text-cyan-300">
                Evidence-Backed Reasoning
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-200">
              {incident.aiAnalysis?.summary}
            </p>

            {incident.aiAnalysis?.reasoningTrace && incident.aiAnalysis.reasoningTrace.length > 0 && (
              <div className="rounded-lg border border-slate-800/80 bg-[#060B16]/80 p-3 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Reasoning Trace
                </div>
                {incident.aiAnalysis.reasoningTrace.map((step, i) => (
                  <div key={i} className="flex items-start gap-2 text-[11px] text-slate-300">
                    <span className="font-mono text-cyan-400">{i + 1}.</span>
                    <span>{step}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 5. Suspected Root Causes */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="h-4 w-4 text-violet-400" />
                Suspected Root Causes
              </h3>
              <span className="text-[11px] text-slate-400">Ranked by memory & log evidence</span>
            </div>

            <div className="space-y-2.5">
              {incident.suspectedRootCauses.map((rc, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-slate-800/80 bg-[#070C17] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                        {rc.category}
                      </span>
                      <p className="text-xs font-medium text-slate-100">{rc.cause}</p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold text-cyan-300">
                      {rc.probability}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                      style={{ width: `${rc.probability}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">{rc.evidence}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* 7. Recommended Solutions (Human-in-the-loop gated) */}
          <Card className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldAlert className="h-4 w-4 text-cyan-400" />
                Recommended Remediation Actions
              </h3>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                Human Approval Required — Auto-Execution Disabled
              </span>
            </div>

            <div className="space-y-3">
              {incident.recommendedSolutions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Historical incident archived. Click "Re-run AI Analysis" to synthesize fresh actions.
                </p>
              ) : (
                incident.recommendedSolutions.map((rec) => (
                  <div
                    key={rec.id}
                    className={cn(
                      'rounded-xl border p-3.5 space-y-2.5 transition-colors',
                      rec.status === 'completed'
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : rec.status === 'accepted'
                        ? 'border-cyan-500/40 bg-cyan-500/5'
                        : rec.status === 'rejected'
                        ? 'border-slate-800 bg-[#070C17]/50 opacity-65'
                        : 'border-slate-800 bg-[#070C17]'
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-100 flex-1">{rec.action}</p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge className={getRiskStyle(rec.riskLevel)}>
                          {rec.riskLevel.toUpperCase()} RISK
                        </Badge>
                        <Badge className="bg-cyan-500/10 text-cyan-300 border-cyan-500/30 font-mono">
                          {rec.confidence}% conf
                        </Badge>
                      </div>
                    </div>

                    <div className="grid gap-2 text-[11px] sm:grid-cols-2">
                      <div className="rounded-md border border-slate-800/70 bg-[#0B1222]/80 px-2.5 py-1.5">
                        <span className="text-slate-500">Supporting Memory: </span>
                        <span className="font-mono font-semibold text-cyan-400">
                          {rec.supportingIncidentId}
                        </span>
                        <span className="block truncate text-slate-400 mt-0.5">
                          {rec.supportingIncidentTitle}
                        </span>
                      </div>
                      <div className="rounded-md border border-slate-800/70 bg-[#0B1222]/80 px-2.5 py-1.5">
                        <span className="text-slate-500">Why this works: </span>
                        <span className="text-slate-300">{rec.whyItWorks}</span>
                      </div>
                    </div>

                    {rec.commandPreview && (
                      <div className="rounded-md border border-slate-800 bg-[#050811] px-3 py-2 font-mono text-[11px] text-cyan-200/90 overflow-x-auto">
                        <span className="text-slate-500 select-none">$ </span>
                        {rec.commandPreview}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-[11px]">
                        {rec.status === 'pending' && (
                          <span className="text-slate-400">Awaiting engineer review</span>
                        )}
                        {rec.status === 'accepted' && (
                          <span className="text-cyan-300 font-medium">
                            Approved by engineer — ready for execution
                          </span>
                        )}
                        {rec.status === 'completed' && (
                          <span className="text-emerald-300 font-medium">
                            Step marked complete
                          </span>
                        )}
                        {rec.status === 'rejected' && (
                          <span className="text-red-300 font-medium">
                            Rejected (logged to improve memory ranking)
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {rec.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={actingRecId === rec.id}
                              onClick={() => handleRecAction(rec, 'accepted')}
                            >
                              <Check className="h-3.5 w-3.5 text-cyan-400" />
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={actingRecId === rec.id}
                              onClick={() => handleRecAction(rec, 'rejected')}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </>
                        )}
                        {rec.status !== 'completed' && rec.status !== 'rejected' && (
                          <Button
                            size="sm"
                            variant="success"
                            disabled={actingRecId === rec.id}
                            onClick={() => handleRecAction(rec, 'completed')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark Step Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* 2. Error Logs */}
          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Terminal className="h-4 w-4 text-red-400" />
                Captured Error Logs & Telemetry
              </h3>
              <span className="font-mono text-[11px] text-slate-500">{incident.affectedService}</span>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg border border-slate-800 bg-[#050811] p-3 font-mono text-[11px] leading-relaxed text-slate-300">
              {incident.errorLogs || 'No raw error logs attached to this incident.'}
            </pre>
          </Card>
        </div>

        {/* Right Column: Similar Matches, Runbooks, Timeline & Notes (5 cols) */}
        <div className="space-y-4 xl:col-span-5">
          {/* 6. Similar Historical Incidents */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <History className="h-4 w-4 text-cyan-400" />
                Similar Historical Incidents
              </h3>
              <button
                onClick={onOpenSimilarTab}
                className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                Open Finder <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {incident.similarIncidents.length === 0 ? (
                <p className="text-xs text-slate-500">No historical matches above threshold.</p>
              ) : (
                incident.similarIncidents.slice(0, 3).map((m) => (
                  <button
                    key={m.incidentId}
                    onClick={onOpenSimilarTab}
                    className="w-full rounded-lg border border-slate-800/80 bg-[#070C17] p-3 text-left hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-cyan-400">
                        {m.incidentId}
                      </span>
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                        {m.similarity}% similarity
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-slate-200 line-clamp-1">{m.title}</p>
                    <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                      Fix ({m.resolutionMinutes}m): {m.resolutionSummary}
                    </p>
                  </button>
                ))
              )}
            </div>
          </Card>

          {/* 8. Relevant Runbooks */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                <BookOpenCheck className="h-4 w-4 text-blue-400" />
                Relevant Runbooks
              </h3>
              <span className="text-[11px] text-slate-400">
                {incident.linkedRunbooks?.length || 0} linked
              </span>
            </div>

            {!incident.linkedRunbooks || incident.linkedRunbooks.length === 0 ? (
              <p className="text-xs text-slate-500">No directly linked runbook for this signature.</p>
            ) : (
              <div className="space-y-3">
                {incident.linkedRunbooks.map((rb) => (
                  <div
                    key={rb.id}
                    className="rounded-lg border border-slate-800/80 bg-[#070C17] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => onNavigateRunbook?.(rb.id)}
                        className="text-left text-xs font-semibold text-blue-300 hover:text-blue-200"
                      >
                        {rb.id}: {rb.title}
                      </button>
                      <span className="font-mono text-[11px] text-emerald-400">
                        {rb.successRate}% success
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {rb.steps.map((st, idx) => {
                        const key = `${rb.id}-${st.id}`;
                        const done = Boolean(checkedSteps[key]);
                        return (
                          <label
                            key={st.id}
                            className="flex items-start gap-2 rounded border border-slate-800/60 bg-[#0B1222]/60 p-2 cursor-pointer hover:border-slate-700"
                          >
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() =>
                                setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className="mt-0.5 accent-cyan-500"
                            />
                            <div className="min-w-0 flex-1">
                              <div
                                className={cn(
                                  'text-[11px] font-medium',
                                  done ? 'line-through text-slate-500' : 'text-slate-200'
                                )}
                              >
                                {idx + 1}. {st.title}
                              </div>
                              {st.command && (
                                <code className="mt-1 block truncate font-mono text-[10px] text-slate-400">
                                  {st.command}
                                </code>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 10. Investigation Timeline + Engineer Notes */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Investigation Timeline</h3>
              <span className="font-mono text-[11px] text-slate-500">
                {incident.timeline?.length || 0} events
              </span>
            </div>

            <div className="max-h-[340px] overflow-y-auto pr-1">
              <InvestigationTimeline events={incident.timeline || []} />
            </div>

            <form onSubmit={handleAddNote} className="flex gap-2 border-t border-slate-800/80 pt-3">
              <Input
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Add investigation note or observation..."
                className="text-xs"
              />
              <Button type="submit" size="sm" disabled={submittingNote || !noteInput.trim()}>
                <Send className="h-3.5 w-3.5" />
                Add
              </Button>
            </form>
          </Card>
        </div>
      </div>

      {/* Resolve & Learn Modal */}
      <Dialog open={resolveOpen} onOpenChange={setResolveOpen}>
        <DialogContent
          title={`Resolve ${incident.id} & Commit to Memory`}
          description="Recording the confirmed root cause and resolution enriches ResolveIQ's vector memory for future incidents."
        >
          <form onSubmit={handleResolveSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Confirmed Root Cause
              </label>
              <Textarea
                rows={2}
                required
                value={rootCauseInput}
                onChange={(e) => setRootCauseInput(e.target.value)}
                placeholder="Describe the verified root cause..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Resolution Summary (What Fixed It)
              </label>
              <Textarea
                rows={3}
                required
                value={resolutionInput}
                onChange={(e) => setResolutionInput(e.target.value)}
                placeholder="Describe the exact remediation steps that restored service..."
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#070C17] p-3 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fixWorked}
                  onChange={(e) => setFixWorked(e.target.checked)}
                  className="accent-emerald-500"
                />
                Mark remediation as verified successful
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#070C17] p-3 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createPM}
                  onChange={(e) => setCreatePM(e.target.checked)}
                  className="accent-cyan-500"
                />
                Auto-generate Post-Mortem & update Memory
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setResolveOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="success" disabled={resolving}>
                <CheckCircle2 className="h-4 w-4" />
                {resolving ? 'Committing to Memory...' : 'Resolve & Commit to Memory'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
