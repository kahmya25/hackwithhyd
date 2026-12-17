import {
  Sparkles,
  CheckCircle2,
  XCircle,
  MessageSquare,
  AlertTriangle,
  Database,
  Activity,
  FileCheck2,
} from 'lucide-react';
import type { TimelineEvent } from '@/types';
import { cn, formatTimeShort } from '@/lib/utils';

function getEventIcon(eventType: string) {
  switch (eventType) {
    case 'symptom_detected':
      return { Icon: Activity, color: 'text-amber-400 border-amber-500/40 bg-amber-500/10' };
    case 'memory_retrieved':
      return { Icon: Database, color: 'text-cyan-400 border-cyan-500/40 bg-cyan-500/10' };
    case 'analysis_completed':
      return { Icon: Sparkles, color: 'text-cyan-300 border-cyan-400/50 bg-cyan-500/15' };
    case 'recommendation_accepted':
    case 'step_completed':
      return { Icon: CheckCircle2, color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10' };
    case 'recommendation_rejected':
      return { Icon: XCircle, color: 'text-red-400 border-red-500/40 bg-red-500/10' };
    case 'note_added':
      return { Icon: MessageSquare, color: 'text-blue-400 border-blue-500/40 bg-blue-500/10' };
    case 'resolved':
    case 'postmortem_committed':
      return { Icon: FileCheck2, color: 'text-emerald-300 border-emerald-400/50 bg-emerald-500/15' };
    default:
      return { Icon: AlertTriangle, color: 'text-slate-300 border-slate-600 bg-slate-800/80' };
  }
}

export function InvestigationTimeline({ events }: { events: TimelineEvent[] }) {
  if (!events.length) {
    return (
      <div className="py-6 text-center text-xs text-slate-500">
        No investigation events recorded yet.
      </div>
    );
  }

  return (
    <div className="relative space-y-0">
      {events.map((ev, idx) => {
        const { Icon, color } = getEventIcon(ev.eventType);
        const isLast = idx === events.length - 1;

        return (
          <div key={ev.id} className="relative flex gap-3 pb-4 last:pb-0">
            {!isLast && (
              <span
                className="absolute left-[13px] top-7 bottom-0 w-px bg-gradient-to-b from-slate-700/80 to-slate-800/40"
                aria-hidden="true"
              />
            )}
            <div
              className={cn(
                'relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
                color
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>

            <div className="min-w-0 flex-1 rounded-lg border border-slate-800/70 bg-[#070C17]/80 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-100">{ev.title}</span>
                <span className="font-mono text-[10px] text-slate-500">
                  {formatTimeShort(ev.timestamp)}
                </span>
              </div>
              {ev.detail && (
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{ev.detail}</p>
              )}
              <div className="mt-1.5 flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium',
                    ev.actorType === 'ai'
                      ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20'
                      : ev.actorType === 'engineer'
                      ? 'bg-blue-500/10 text-blue-300 border border-blue-500/20'
                      : 'bg-slate-800 text-slate-400'
                  )}
                >
                  {ev.actor}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
