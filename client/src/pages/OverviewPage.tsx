import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Flame,
  CheckCircle2,
  Clock,
  Database,
  Sparkles,
  ArrowRight,
  Cpu,
  AlertTriangle,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { OverviewAnalytics } from '@/types';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { cn, formatRelativeTime, getSeverityStyle } from '@/lib/utils';
import {
  AffectedServicesChart,
  IncidentTrendsChart,
  SeverityDistributionChart,
} from '@/components/charts/DashboardCharts';

export function OverviewPage({ workspace }: { workspace: string }) {
  const [data, setData] = useState<OverviewAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    const wsParam = workspace === 'All Workspaces' ? 'all' : workspace;
    api
      .getOverviewAnalytics(wsParam)
      .then(setData)
      .finally(() => setLoading(false));
  }, [workspace]);

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-slate-900/60" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="h-72 lg:col-span-7 animate-pulse bg-slate-900/60" />
          <Card className="h-72 lg:col-span-5 animate-pulse bg-slate-900/60" />
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total Incidents',
      value: data.kpis.totalIncidents,
      sub: 'Across tracked services',
      icon: Activity,
      color: 'text-blue-400',
      border: 'border-blue-500/20',
    },
    {
      label: 'Active Incidents',
      value: data.kpis.activeIncidents,
      sub: 'Requires SRE triage',
      icon: Flame,
      color: 'text-red-400',
      border: 'border-red-500/25',
    },
    {
      label: 'Resolved Incidents',
      value: data.kpis.resolvedIncidents,
      sub: 'Verified & archived',
      icon: CheckCircle2,
      color: 'text-emerald-400',
      border: 'border-emerald-500/20',
    },
    {
      label: 'Avg Resolution Time',
      value: `${data.kpis.avgResolutionMinutes}m`,
      sub: '-47% vs baseline',
      icon: Clock,
      color: 'text-amber-400',
      border: 'border-amber-500/20',
    },
    {
      label: 'Memory Knowledge Base',
      value: data.kpis.memoryKnowledgeSize,
      sub: 'Incidents, runbooks & PMs',
      icon: Database,
      color: 'text-cyan-400',
      border: 'border-cyan-500/25',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-white">Operations & Memory Overview</h1>
          <p className="text-xs text-slate-400">
            Real-time incident posture enriched by ResolveIQ organizational memory • {workspace}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/memory')}>
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            Explore Memory Graph
          </Button>
          <Button size="sm" onClick={() => navigate('/dashboard/incidents')}>
            Manage Live Incidents
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 5 Metric Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <Card key={k.label} className={cn('p-4 transition-colors hover:border-slate-700', k.border)}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{k.label}</span>
                <Icon className={cn('h-4 w-4', k.color)} />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-white">{k.value}</div>
              <div className="mt-1 text-[11px] text-slate-500">{k.sub}</div>
            </Card>
          );
        })}
      </div>

      {/* Trends + Severity Distribution */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">Incident Volume & MTTR Trend</h2>
              <p className="text-[11px] text-slate-400">Weekly incident count vs average resolution minutes</p>
            </div>
            <span className="rounded border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
              MTTR Improving
            </span>
          </div>
          <IncidentTrendsChart data={data.trendsOverTime} />
        </Card>

        <Card className="p-4 lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-white">Severity Distribution</h2>
            <p className="text-[11px] text-slate-400">Breakdown across tracked incidents</p>
          </div>
          <SeverityDistributionChart data={data.severityDistribution} />
        </Card>
      </div>

      {/* Affected Services + AI Insights */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-white">Most Affected Services</h2>
            <p className="text-[11px] text-slate-400">Total historical vs active incidents per service</p>
          </div>
          <AffectedServicesChart data={data.mostAffectedServices} />
        </Card>

        <div className="surface-ai rounded-xl p-4 lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              AI-Generated Memory Insights
            </h2>
            <span className="text-[11px] font-mono text-cyan-300/90">Auto-synthesized</span>
          </div>
          <div className="space-y-2.5">
            {data.aiInsights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-lg border border-slate-800/80 bg-[#070C17]/85 p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-100">{ins.title}</div>
                  <p className="text-[11px] leading-relaxed text-slate-400">{ins.detail}</p>
                </div>
                <span className="shrink-0 self-start rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 font-mono text-[10px] font-semibold text-cyan-300">
                  {ins.impact}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Incident Activity + Frequently Occurring Root Causes */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recent Incident Activity</h2>
            <button
              onClick={() => navigate('/dashboard/incidents')}
              className="text-xs text-cyan-400 hover:text-cyan-300"
            >
              View all
            </button>
          </div>
          <div className="space-y-2">
            {data.recentActivity.map((act) => (
              <button
                key={act.id}
                onClick={() => navigate(`/dashboard/investigation/${act.incidentId}`)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#070C17] p-2.5 text-left hover:border-cyan-500/35 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold text-cyan-400">
                      {act.incidentId}
                    </span>
                    <Badge className={getSeverityStyle(act.severity)}>{act.severity}</Badge>
                    <span className="text-[11px] text-slate-500">{act.service}</span>
                  </div>
                  <p className="mt-1 truncate text-xs font-medium text-slate-200">{act.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">{act.detail}</p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                  {formatRelativeTime(act.timestamp)}
                </span>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-4 lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Cpu className="h-4 w-4 text-violet-400" />
              Frequently Occurring Root Causes
            </h2>
            <span className="text-[11px] text-slate-400">Recurring patterns in memory</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="pb-2 font-medium">Root Cause Cluster</th>
                  <th className="pb-2 font-medium">Service</th>
                  <th className="pb-2 font-medium text-right">Count</th>
                  <th className="pb-2 font-medium text-right">Avg MTTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.rootCausePatterns.map((rc) => (
                  <tr key={rc.category} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-2 font-medium text-slate-200">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        <span>{rc.category}</span>
                      </div>
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-400">{rc.service}</td>
                    <td className="py-2.5 text-right font-mono text-slate-200">{rc.count}</td>
                    <td className="py-2.5 text-right font-mono text-cyan-300">{rc.avgMttr}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
