import { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Plus,
  Search,
  ShieldAlert,
  Clock,
  CheckCircle2,
  Copy,
  Check,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Runbook } from '@/types';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  Input,
  Textarea,
} from '@/components/ui/primitives';
import { cn, getRiskStyle } from '@/lib/utils';

export function RunbooksPage() {
  const [runbooks, setRunbooks] = useState<Runbook[]>([]);
  const [selected, setSelected] = useState<Runbook | null>(null);
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [service, setService] = useState('payment-service');
  const [category, setCategory] = useState('Database');
  const [description, setDescription] = useState('');
  const [stepTitle, setStepTitle] = useState('');
  const [stepCommand, setStepCommand] = useState('');

  async function load() {
    const list = await api.getRunbooks();
    setRunbooks(list);
    if (!selected && list[0]) setSelected(list[0]);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = runbooks.filter((r) => {
    const q = search.toLowerCase();
    return (
      r.id.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.service.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
    );
  });

  function copyCommand(id: string, cmd: string) {
    navigator.clipboard.writeText(cmd);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const created = await api.createRunbook({
      title,
      service,
      category,
      description,
      steps: [
        {
          title: stepTitle || 'Verify service telemetry',
          description: 'Human-verified diagnostic verification step',
          command: stepCommand || `kubectl get pods -l app=${service} -n production`,
          riskLevel: 'low',
          requiresApproval: true,
        },
      ],
    });
    setCreateOpen(false);
    setTitle('');
    setDescription('');
    setStepTitle('');
    setStepCommand('');
    await load();
    setSelected(created);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
            <BookOpenCheck className="h-5 w-5 text-blue-400" />
            Operational Runbooks
          </h1>
          <p className="text-xs text-slate-400">
            Verified remediation playbooks linked automatically to matching incidents in memory.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New Runbook
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left List */}
        <div className="space-y-3 lg:col-span-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search runbooks by service, ID, or category..."
              className="pl-8 text-xs"
            />
          </div>

          <div className="space-y-2">
            {filtered.map((rb) => {
              const active = selected?.id === rb.id;
              return (
                <button
                  key={rb.id}
                  onClick={() => setSelected(rb)}
                  className={cn(
                    'w-full rounded-xl border p-3.5 text-left transition-all',
                    active
                      ? 'border-blue-500/50 bg-blue-500/10'
                      : 'border-slate-800/80 bg-[#0B1222]/90 hover:border-slate-700'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-cyan-400">{rb.id}</span>
                    <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30 font-mono">
                      {rb.successRate}% fix rate
                    </Badge>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-white">{rb.title}</div>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="font-mono text-slate-300">{rb.service}</span>
                    <span>•</span>
                    <span>{rb.category}</span>
                    <span>•</span>
                    <span>{rb.timesUsed} uses</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-7">
          {selected ? (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-cyan-400">{selected.id}</span>
                    <Badge className="bg-blue-500/15 text-blue-300 border-blue-500/30">
                      {selected.service}
                    </Badge>
                    <Badge className="bg-slate-800 text-slate-300 border-slate-700">
                      {selected.category}
                    </Badge>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-white">{selected.title}</h2>
                  <p className="mt-1 text-xs text-slate-400">{selected.description}</p>
                </div>

                <div className="flex gap-3 text-right">
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Success</div>
                    <div className="font-mono text-lg font-bold text-emerald-400">
                      {selected.successRate}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Avg Time</div>
                    <div className="font-mono text-lg font-bold text-slate-200 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {selected.avgDurationMins}m
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
                Commands are human-verified templates. Copy and execute only after peer/SRE review.
              </div>

              <div className="space-y-3">
                {selected.steps.map((st, idx) => (
                  <div
                    key={st.id}
                    className="rounded-xl border border-slate-800 bg-[#070C17] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 font-mono text-[11px] font-bold text-cyan-300">
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-white">{st.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge className={getRiskStyle(st.riskLevel)}>
                          {st.riskLevel.toUpperCase()}
                        </Badge>
                        {st.requiresApproval && (
                          <Badge className="bg-slate-800 text-slate-300 border-slate-700">
                            Approval Required
                          </Badge>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-400">{st.description}</p>
                    {st.command && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#050811] px-3 py-2">
                        <code className="font-mono text-[11px] text-cyan-200 overflow-x-auto">
                          {st.command}
                        </code>
                        <button
                          onClick={() => copyCommand(st.id, st.command)}
                          className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                          title="Copy command"
                        >
                          {copiedId === st.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {selected.linkedRootCauses.length > 0 && (
                <div className="border-t border-slate-800/80 pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Linked Historical Root Causes
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {selected.linkedRootCauses.map((rc) => (
                      <span
                        key={rc}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#070C17] px-2.5 py-1 text-[11px] text-slate-300"
                      >
                        <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                        {rc}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          ) : (
            <Card className="p-12 text-center text-xs text-slate-500">Select a runbook to view steps.</Card>
          )}
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent title="Create Operational Runbook">
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Runbook Title</label>
              <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. CoreDNS Pod Scaling & Cache Flush" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Service</label>
                <Input required value={service} onChange={(e) => setService(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
                <Input required value={category} onChange={(e) => setCategory(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
              <Textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Primary Verification Step</label>
              <Input value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} placeholder="e.g. Inspect CoreDNS error logs" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Command Template</label>
              <Input value={stepCommand} onChange={(e) => setStepCommand(e.target.value)} className="font-mono text-xs" placeholder="kubectl -n kube-system logs -l k8s-app=kube-dns" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">Save Runbook</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
