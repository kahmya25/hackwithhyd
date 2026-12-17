import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Sparkles,
  ArrowUpRight,
  Clock,
  Filter,
  CheckCircle2,
  Flame,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident } from '@/types';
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
  formatDateShort,
  formatRelativeTime,
  getSeverityStyle,
  getStatusStyle,
} from '@/lib/utils';

const SERVICES = [
  'payment-service',
  'checkout-api',
  'auth-gateway',
  'order-worker',
  'api-gateway',
  'notification-service',
  'inventory-service',
  'search-service',
];

const ENGINEERS = ['Elena Rostova', 'Marcus Vance', 'Priya Nair', 'Devon Brooks', 'Sofia Chen'];

const DEMO_TEMPLATES = [
  {
    label: 'DB Pool HTTP 500',
    title: 'Payment service returning HTTP 500 errors under checkout load',
    service: 'payment-service',
    severity: 'critical',
    description:
      'Error rate spiked on /v2/payments/authorize with HikariPool acquisition timeouts and PostgreSQL slot exhaustion.',
    logs: `2026-12-17T15:02:11Z ERROR [payment-service] HikariPool-1 - Connection is not available, request timed out after 30001ms.\n2026-12-17T15:02:12Z ERROR [payment-service] SQLTransientConnectionException: remaining connection slots are reserved for superuser connections\n2026-12-17T15:02:14Z ERROR [api-gateway] HTTP 500 Internal Server Error POST /v2/payments/authorize`,
  },
  {
    label: 'Kafka Lag Surge',
    title: 'Notification service Kafka consumer lag spiking past 200k',
    service: 'notification-service',
    severity: 'high',
    description:
      'Webhook delivery delayed across EU cluster. Consumer group continuously rebalancing due to slow downstream SMTP timeouts.',
    logs: `2026-12-17T15:04:01Z WARN  [notification-service] Consumer group notif-dispatch-cg revoking partitions for rebalance\n2026-12-17T15:04:05Z ERROR [notification-service] CommitFailedException: max.poll.interval.ms exceeded`,
  },
];

export function IncidentsPage({
  mode,
  workspace,
}: {
  mode: 'live' | 'history';
  workspace: string;
}) {
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [severity, setSeverity] = useState('all');
  const [status, setStatus] = useState(mode === 'history' ? 'resolved' : 'active');
  const [service, setService] = useState('all');
  const [dateRange, setDateRange] = useState('all');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newLogs, setNewLogs] = useState('');
  const [newService, setNewService] = useState('payment-service');
  const [newSeverity, setNewSeverity] = useState('critical');
  const [newEngineer, setNewEngineer] = useState('Elena Rostova');
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    setStatus(mode === 'history' ? 'resolved' : 'active');
  }, [mode]);

  async function loadIncidents() {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (status !== 'all') params.status = status;
      if (severity !== 'all') params.severity = severity;
      if (service !== 'all') params.service = service;
      if (dateRange !== 'all') params.dateRange = dateRange;
      if (workspace !== 'All Workspaces') params.workspace = workspace;
      if (search.trim()) params.search = search.trim();
      if (mode === 'history') params.historical = 'true';

      const list = await api.getIncidents(params);
      setIncidents(list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadIncidents();
  }, [mode, severity, status, service, dateRange, workspace]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    setSubmitting(true);
    try {
      const created = await api.createIncident({
        title: newTitle.trim(),
        description: newDesc.trim(),
        errorLogs: newLogs.trim(),
        affectedService: newService,
        severity: newSeverity,
        assignedEngineer: newEngineer,
        workspace: workspace === 'All Workspaces' ? 'Production — Core Platform' : workspace,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDesc('');
      setNewLogs('');
      navigate(`/dashboard/investigation/${created.id}`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
            {mode === 'live' ? (
              <>
                <Flame className="h-5 w-5 text-red-400" />
                Live Incident Management
              </>
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                Incident History & Memory Archive
              </>
            )}
          </h1>
          <p className="text-xs text-slate-400">
            {mode === 'live'
              ? 'Active production incidents undergoing AI-assisted root cause investigation.'
              : 'Resolved historical incidents indexed into ResolveIQ vector memory.'}
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Create New Incident
        </Button>
      </div>

      {/* Filters Bar */}
      <Card className="p-3.5">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadIncidents()}
              placeholder="Filter by ID, title, or root cause..."
              className="pl-8 text-xs"
            />
          </div>

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
          >
            {mode === 'live' ? (
              <>
                <option value="active">All Active</option>
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="mitigated">Mitigated</option>
                <option value="all">Include Resolved</option>
              </>
            ) : (
              <>
                <option value="resolved">Resolved</option>
                <option value="all">All Statuses</option>
              </>
            )}
          </select>

          <select
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="h-9 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
          >
            <option value="all">All Services</option>
            {SERVICES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="h-9 flex-1 rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none"
            >
              <option value="all">Any Date</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
            <Button variant="secondary" size="sm" onClick={loadIncidents} title="Apply filters">
              <Filter className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Incidents Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">Loading incidents...</div>
        ) : incidents.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">No incidents match your filters.</p>
            <p className="text-xs text-slate-500">
              Adjust filter criteria or create a new incident to trigger AI memory analysis.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/90 bg-[#070C17] text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Incident Title</th>
                  <th className="px-4 py-3 font-medium">Service</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Engineer</th>
                  <th className="px-4 py-3 font-medium">AI Status</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {incidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => navigate(`/dashboard/investigation/${inc.id}`)}
                    className="cursor-pointer transition-colors hover:bg-slate-800/35"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-400 whitespace-nowrap">
                      {inc.id}
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <div className="font-medium text-slate-100 truncate">{inc.title}</div>
                      {inc.rootCause && (
                        <div className="mt-0.5 truncate text-[11px] text-slate-400">
                          Root cause: {inc.rootCause}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {inc.affectedService}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge className={getSeverityStyle(inc.severity)}>{inc.severity}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge className={getStatusStyle(inc.status)}>{inc.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                      {inc.assignedEngineer}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                        <Sparkles className="h-3 w-3" />
                        {inc.confidenceScore}% ready
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <Clock className="h-3 w-3 text-slate-500" />
                        {mode === 'history'
                          ? formatDateShort(inc.createdAt)
                          : formatRelativeTime(inc.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400">
                        Investigate <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create New Incident Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="Report New Production Incident"
          description="Submitting immediately extracts symptoms, queries persistent memory, and launches AI investigation."
        >
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-500">Load demo scenario:</span>
            {DEMO_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setNewTitle(tpl.title);
                  setNewService(tpl.service);
                  setNewSeverity(tpl.severity);
                  setNewDesc(tpl.description);
                  setNewLogs(tpl.logs);
                }}
                className="rounded-md border border-slate-700 bg-[#070C17] px-2.5 py-1 text-[11px] text-cyan-300 hover:border-cyan-500/50"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Incident Title</label>
              <Input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g. Payment service returning HTTP 500 errors"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Affected Service
                </label>
                <select
                  value={newService}
                  onChange={(e) => setNewService(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-100"
                >
                  {SERVICES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Severity</label>
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-100"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Assigned Engineer
                </label>
                <select
                  value={newEngineer}
                  onChange={(e) => setNewEngineer(e.target.value)}
                  className="h-9 w-full rounded-lg border border-slate-800 bg-[#070C17] px-2.5 text-xs text-slate-100"
                >
                  {ENGINEERS.map((eng) => (
                    <option key={eng} value={eng}>
                      {eng}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
              <Textarea
                required
                rows={2}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Describe customer impact, blast radius, and observed metrics..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Error Logs / Stack Trace
              </label>
              <Textarea
                rows={4}
                value={newLogs}
                onChange={(e) => setNewLogs(e.target.value)}
                className="font-mono text-xs"
                placeholder="Paste error logs for semantic & pattern memory matching..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <Sparkles className="h-4 w-4" />
                {submitting ? 'Triggering AI Investigation...' : 'Create & Investigate'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
