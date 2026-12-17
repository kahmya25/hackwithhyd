import React, { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, ExternalLink, Layers, Cpu, BookOpenCheck, Flame } from 'lucide-react';
import type { MemoryGraphEdge, MemoryGraphNode } from '@/types';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { cn, getSeverityStyle } from '@/lib/utils';

interface PositionedNode extends MemoryGraphNode {
  x: number;
  y: number;
}

const NODE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  service: { fill: 'rgba(59,130,246,0.22)', stroke: '#3B82F6', text: '#93C5FD' },
  incident: { fill: 'rgba(6,182,212,0.18)', stroke: '#06B6D4', text: '#67E8F9' },
  root_cause: { fill: 'rgba(139,92,246,0.22)', stroke: '#8B5CF6', text: '#C4B5FD' },
  runbook: { fill: 'rgba(16,185,129,0.20)', stroke: '#10B981', text: '#6EE7B7' },
};

export function MemoryGraphCanvas({
  nodes,
  edges,
  onOpenIncident,
  onOpenRunbook,
}: {
  nodes: MemoryGraphNode[];
  edges: MemoryGraphEdge[];
  onOpenIncident: (id: string) => void;
  onOpenRunbook: (id: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(nodes[0]?.id || null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const width = 920;
  const height = 560;
  const cx = width / 2;
  const cy = height / 2;

  const positioned = useMemo(() => {
    const filteredNodes =
      typeFilter === 'all' ? nodes : nodes.filter((n) => n.type === typeFilter);

    const services = filteredNodes.filter((n) => n.type === 'service');
    const incidents = filteredNodes.filter((n) => n.type === 'incident');
    const rootCauses = filteredNodes.filter((n) => n.type === 'root_cause');
    const runbooks = filteredNodes.filter((n) => n.type === 'runbook');

    const map = new Map<string, PositionedNode>();

    const placeRing = (list: MemoryGraphNode[], rx: number, ry: number, offsetAngle = 0) => {
      list.forEach((node, idx) => {
        const angle = offsetAngle + (idx / Math.max(1, list.length)) * Math.PI * 2;
        map.set(node.id, {
          ...node,
          x: cx + Math.cos(angle) * rx,
          y: cy + Math.sin(angle) * ry,
        });
      });
    };

    placeRing(services, 125, 85, -Math.PI / 2);
    placeRing(incidents, 260, 175, -Math.PI / 3);
    placeRing(rootCauses, 395, 240, 0.2);
    placeRing(runbooks, 360, 225, Math.PI / 4);

    return { nodes: Array.from(map.values()), map };
  }, [nodes, typeFilter]);

  const activeFocusId = hoveredId || selectedId;
  const connectedIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeFocusId) return set;
    set.add(activeFocusId);
    for (const e of edges) {
      if (e.source === activeFocusId) set.add(e.target);
      if (e.target === activeFocusId) set.add(e.source);
    }
    return set;
  }, [edges, activeFocusId]);

  const selectedNode = positioned.map.get(selectedId || '') || positioned.nodes[0] || null;
  const selectedNeighbors = useMemo(() => {
    if (!selectedNode) return [];
    const list: Array<{ node: PositionedNode; relation: string }> = [];
    for (const e of edges) {
      if (e.source === selectedNode.id && positioned.map.has(e.target)) {
        list.push({ node: positioned.map.get(e.target)!, relation: e.relation });
      } else if (e.target === selectedNode.id && positioned.map.has(e.source)) {
        list.push({ node: positioned.map.get(e.source)!, relation: e.relation });
      }
    }
    return list;
  }, [selectedNode, edges, positioned.map]);

  function getIncidentFill(n: MemoryGraphNode) {
    if (n.type !== 'incident') return NODE_COLORS[n.type] || NODE_COLORS.service;
    if (n.status !== 'resolved') {
      return n.severity === 'critical'
        ? { fill: 'rgba(239,68,68,0.26)', stroke: '#EF4444', text: '#FCA5A5' }
        : { fill: 'rgba(245,158,11,0.24)', stroke: '#F59E0B', text: '#FCD34D' };
    }
    return NODE_COLORS.incident;
  }

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      {/* Left Interactive Canvas */}
      <Card className="xl:col-span-8 overflow-hidden flex flex-col">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#070C17] px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: 'All Nodes' },
              { id: 'incident', label: 'Incidents' },
              { id: 'service', label: 'Services' },
              { id: 'root_cause', label: 'Root Causes' },
              { id: 'runbook', label: 'Runbooks' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setTypeFilter(tab.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  typeFilter === tab.id
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              aria-label="Reset view"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* SVG Viewport */}
        <div
          className="relative h-[500px] w-full cursor-grab active:cursor-grabbing bg-[#050811]"
          onMouseDown={(e) => {
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
        >
          <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full select-none">
            <defs>
              <radialGradient id="memGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(6,182,212,0.10)" />
                <stop offset="100%" stopColor="rgba(5,8,17,0)" />
              </radialGradient>
            </defs>

            <rect width={width} height={height} fill="url(#memGlow)" />

            <g transform={`translate(${pan.x}, ${pan.y}) translate(${cx}, ${cy}) scale(${zoom}) translate(${-cx}, ${-cy})`}>
              {/* Orbital Guide Rings */}
              <ellipse cx={cx} cy={cy} rx={125} ry={85} fill="none" stroke="rgba(148,163,184,0.07)" strokeDasharray="4 4" />
              <ellipse cx={cx} cy={cy} rx={260} ry={175} fill="none" stroke="rgba(148,163,184,0.07)" strokeDasharray="4 4" />
              <ellipse cx={cx} cy={cy} rx={395} ry={240} fill="none" stroke="rgba(148,163,184,0.06)" strokeDasharray="4 4" />

              {/* Edges */}
              {edges.map((e) => {
                const src = positioned.map.get(e.source);
                const tgt = positioned.map.get(e.target);
                if (!src || !tgt) return null;
                const isHighlighted =
                  activeFocusId && (e.source === activeFocusId || e.target === activeFocusId);
                return (
                  <line
                    key={e.id}
                    x1={src.x}
                    y1={src.y}
                    x2={tgt.x}
                    y2={tgt.y}
                    stroke={isHighlighted ? '#22D3EE' : 'rgba(148,163,184,0.16)'}
                    strokeWidth={isHighlighted ? 1.8 : 1}
                    strokeOpacity={activeFocusId && !isHighlighted ? 0.2 : 0.9}
                  />
                );
              })}

              {/* Nodes */}
              {positioned.nodes.map((node) => {
                const colors = getIncidentFill(node);
                const isSelected = selectedNode?.id === node.id;
                const dimmed = activeFocusId && !connectedIds.has(node.id);
                const r = node.type === 'service' ? 18 : node.type === 'incident' ? 14 : 12;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    className="cursor-pointer transition-opacity duration-150"
                    style={{ opacity: dimmed ? 0.25 : 1 }}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedId(node.id);
                    }}
                  >
                    {isSelected && (
                      <circle r={r + 6} fill="none" stroke="#22D3EE" strokeWidth={1.5} strokeDasharray="3 2" />
                    )}
                    <circle
                      r={r}
                      fill={colors.fill}
                      stroke={colors.stroke}
                      strokeWidth={isSelected ? 2.2 : 1.5}
                    />
                    <text
                      y={r + 13}
                      textAnchor="middle"
                      fill={colors.text}
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={600}
                    >
                      {node.label.length > 20 ? `${node.label.slice(0, 18)}…` : node.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-3 rounded-lg border border-slate-800/90 bg-[#070C17]/90 px-3 py-1.5 text-[11px]">
            <span className="flex items-center gap-1.5 text-blue-300">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500" /> Service
            </span>
            <span className="flex items-center gap-1.5 text-cyan-300">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-500" /> Memory Incident
            </span>
            <span className="flex items-center gap-1.5 text-red-300">
              <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Active Critical
            </span>
            <span className="flex items-center gap-1.5 text-violet-300">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Root Cause
            </span>
            <span className="flex items-center gap-1.5 text-emerald-300">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Runbook
            </span>
          </div>
        </div>
      </Card>

      {/* Right Inspector Panel */}
      <Card className="xl:col-span-4 p-4 flex flex-col justify-between space-y-4">
        {selectedNode ? (
          <div className="space-y-4">
            <div className="border-b border-slate-800/80 pb-3">
              <div className="flex items-center justify-between gap-2">
                <Badge className="bg-slate-800 text-cyan-300 border-cyan-500/30 uppercase">
                  {selectedNode.type.replace('_', ' ')}
                </Badge>
                {selectedNode.severity && (
                  <Badge className={getSeverityStyle(selectedNode.severity)}>
                    {selectedNode.severity}
                  </Badge>
                )}
              </div>
              <h3 className="mt-2 text-sm font-semibold text-white">
                {String(selectedNode.meta.title || selectedNode.meta.fullText || selectedNode.label)}
              </h3>
              {selectedNode.service && (
                <p className="mt-1 text-xs text-slate-400">
                  Service: <span className="font-mono text-slate-200">{selectedNode.service}</span>
                </p>
              )}
            </div>

            {typeof selectedNode.meta.rootCause === 'string' && selectedNode.meta.rootCause && (
              <div className="rounded-lg border border-slate-800 bg-[#070C17] p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-violet-400">
                  Learned Root Cause
                </div>
                <p className="mt-1 text-xs text-slate-300">{selectedNode.meta.rootCause}</p>
              </div>
            )}

            {typeof selectedNode.meta.resolutionSummary === 'string' && selectedNode.meta.resolutionSummary && (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                  Verified Fix
                </div>
                <p className="mt-1 text-xs text-slate-200">{selectedNode.meta.resolutionSummary}</p>
              </div>
            )}

            <div>
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Connected Memory Edges ({selectedNeighbors.length})
              </div>
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {selectedNeighbors.map(({ node, relation }, i) => (
                  <button
                    key={`${node.id}-${i}`}
                    onClick={() => setSelectedId(node.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#070C17] px-2.5 py-2 text-left hover:border-cyan-500/40"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {node.type === 'service' && <Layers className="h-3.5 w-3.5 text-blue-400 shrink-0" />}
                      {node.type === 'incident' && <Flame className="h-3.5 w-3.5 text-cyan-400 shrink-0" />}
                      {node.type === 'root_cause' && <Cpu className="h-3.5 w-3.5 text-violet-400 shrink-0" />}
                      {node.type === 'runbook' && <BookOpenCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                      <span className="truncate text-xs text-slate-200">{node.label}</span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                      {relation.replace('_', ' ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {selectedNode.type === 'incident' && typeof selectedNode.meta.incidentId === 'string' && (
              <Button
                className="w-full"
                onClick={() => onOpenIncident(String(selectedNode.meta.incidentId))}
              >
                Open {String(selectedNode.meta.incidentId)} in AI Workspace
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
            {selectedNode.type === 'runbook' && typeof selectedNode.meta.runbookId === 'string' && (
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => onOpenRunbook(String(selectedNode.meta.runbookId))}
              >
                Inspect Runbook {String(selectedNode.meta.runbookId)}
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-500">
            Click any node in the memory graph to inspect its relationships.
          </div>
        )}
      </Card>
    </div>
  );
}
