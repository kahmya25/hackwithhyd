import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { BarChart3, Sparkles, Clock, CheckCircle2, Database } from 'lucide-react';
import { api } from '@/lib/api';
import { Card } from '@/components/ui/primitives';

export function AnalyticsPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof api.getDeepAnalytics>> | null>(null);

  useEffect(() => {
    api.getDeepAnalytics().then(setData);
  }, []);

  if (!data) {
    return <Card className="p-12 text-center text-xs text-slate-400">Loading intelligence metrics...</Card>;
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
          <BarChart3 className="h-5 w-5 text-blue-400" />
          Incident Intelligence & Memory Analytics
        </h1>
        <p className="text-xs text-slate-400">
          Measuring how persistent incident memory reduces MTTR and prevents repeated triage work.
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Memory Reuse Rate</span>
            <Database className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-cyan-300">
            {data.summary.memoryReuseRate}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">New incidents matched to prior memory</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>AI Fix Acceptance</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-emerald-300">
            {data.summary.recommendationAcceptanceRate}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Engineer-approved recommendations</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Avg AI Confidence</span>
            <Sparkles className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white">
            {data.summary.avgConfidenceScore}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Across active & historical analyses</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Engineering Hours Saved</span>
            <Clock className="h-4 w-4 text-blue-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-blue-300">
            {data.summary.hoursSavedThisQuarter}h
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Estimated triage time avoided this quarter</div>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white">MTTR: Without Memory vs ResolveIQ</h2>
            <p className="text-[11px] text-slate-400">Average resolution minutes per incident over 6 months</p>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.mttrComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1222',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="withoutMemory" name="Baseline (No Memory)" fill="#475569" radius={[4, 4, 0, 0]} />
                <Bar dataKey="withResolveIQ" name="With ResolveIQ Memory" fill="#06B6D4" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Memory Intelligence Compounding Curve</h2>
            <p className="text-[11px] text-slate-400">As incident memory grows, match reuse & accuracy climb steadily</p>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.memoryReuseTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.08)" vertical={false} />
                <XAxis dataKey="month" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0B1222',
                    borderColor: 'rgba(148,163,184,0.2)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="reuseRate" name="Memory Reuse %" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="accuracy" name="Root Cause Accuracy %" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Runbook Effectiveness Table */}
      <Card className="p-4 space-y-3">
        <h2 className="text-sm font-semibold text-white">Runbook Effectiveness Leaderboard</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="pb-2">Runbook</th>
                <th className="pb-2">Service</th>
                <th className="pb-2 text-right">Times Used</th>
                <th className="pb-2 text-right">Avg Duration</th>
                <th className="pb-2 text-right">Success Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {data.runbookEffectiveness.map((rb) => (
                <tr key={rb.id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 font-medium text-slate-200">
                    <span className="font-mono text-cyan-400 mr-2">{rb.id}</span>
                    {rb.title}
                  </td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-400">{rb.service}</td>
                  <td className="py-2.5 text-right font-mono text-slate-200">{rb.times_used}</td>
                  <td className="py-2.5 text-right font-mono text-slate-300">{rb.avg_duration_mins}m</td>
                  <td className="py-2.5 text-right font-mono font-bold text-emerald-400">
                    {rb.success_rate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
