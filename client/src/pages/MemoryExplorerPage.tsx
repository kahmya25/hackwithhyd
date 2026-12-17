import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Network, Search, Sparkles, Database } from 'lucide-react';
import { api } from '@/lib/api';
import type { MemoryGraphEdge, MemoryGraphNode, SimilarIncidentMatch } from '@/types';
import { Button, Card, Input, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { MemoryGraphCanvas } from '@/components/memory/MemoryGraphCanvas';
import { SimilarIncidentFinder } from '@/components/investigation/SimilarIncidentFinder';

export function MemoryExplorerPage() {
  const navigate = useNavigate();
  const [nodes, setNodes] = useState<MemoryGraphNode[]>([]);
  const [edges, setEdges] = useState<MemoryGraphEdge[]>([]);
  const [stats, setStats] = useState({ totalNodes: 0, totalEdges: 0, incidentNodes: 0, runbookNodes: 0 });
  const [loading, setLoading] = useState(true);

  const [semanticQuery, setSemanticQuery] = useState('');
  const [queryMatches, setQueryMatches] = useState<SimilarIncidentMatch[] | null>(null);
  const [queryDims, setQueryDims] = useState<number>(176);
  const [querying, setQuerying] = useState(false);

  useEffect(() => {
    api
      .getMemoryGraph()
      .then((res) => {
        setNodes(res.nodes);
        setEdges(res.edges);
        setStats(res.stats);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSemanticQuery(e: React.FormEvent) {
    e.preventDefault();
    if (!semanticQuery.trim()) return;
    setQuerying(true);
    try {
      const res = await api.queryMemory(semanticQuery.trim());
      setQueryMatches(res.matches);
      setQueryDims(res.vectorDimensions);
    } finally {
      setQuerying(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
            <Network className="h-5 w-5 text-cyan-400" />
            Visual Memory Explorer
          </h1>
          <p className="text-xs text-slate-400">
            Interactive knowledge graph linking incidents, services, learned root causes, and verified runbooks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-lg border border-slate-800 bg-[#0B1222] px-3 py-1.5 font-mono text-xs text-slate-300">
            <span className="text-cyan-400 font-bold">{stats.totalNodes}</span> nodes •{' '}
            <span className="text-blue-400 font-bold">{stats.totalEdges}</span> edges
          </div>
        </div>
      </div>

      {/* Live Semantic Memory Search Bar */}
      <Card className="p-3.5">
        <form onSubmit={handleSemanticQuery} className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-cyan-400" />
            <Input
              value={semanticQuery}
              onChange={(e) => setSemanticQuery(e.target.value)}
              placeholder="Query vector memory semantically (e.g. 'HikariPool timeout HTTP 500 on payment' or 'x509 TLS expired')..."
              className="pl-8 text-xs"
            />
          </div>
          <Button type="submit" size="sm" disabled={querying}>
            <Sparkles className="h-3.5 w-3.5" />
            {querying ? 'Querying Vectors...' : 'Semantic Vector Search'}
          </Button>
          {queryMatches && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setQueryMatches(null);
                setSemanticQuery('');
              }}
            >
              Clear
            </Button>
          )}
        </form>

        {queryMatches && (
          <div className="mt-3 border-t border-slate-800/80 pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5 text-cyan-300 font-medium">
                <Database className="h-3.5 w-3.5" />
                Top Vector Memory Matches ({queryDims}-dim embedding)
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {queryMatches.slice(0, 3).map((m) => (
                <button
                  key={m.incidentId}
                  onClick={() => navigate(`/dashboard/investigation/${m.incidentId}`)}
                  className="rounded-lg border border-slate-800 bg-[#070C17] p-2.5 text-left hover:border-cyan-500/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-cyan-400">{m.incidentId}</span>
                    <span className="font-mono text-xs font-bold text-cyan-300">{m.similarity}%</span>
                  </div>
                  <div className="mt-1 truncate text-xs font-medium text-slate-200">{m.title}</div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">{m.rootCause}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Tabs defaultValue="graph">
        <TabsList>
          <TabsTrigger value="graph">
            <Network className="h-3.5 w-3.5" />
            Interactive Knowledge Graph
          </TabsTrigger>
          <TabsTrigger value="finder">
            <Search className="h-3.5 w-3.5" />
            Similar Incident Finder
          </TabsTrigger>
        </TabsList>

        <TabsContent value="graph" className="mt-3">
          {loading ? (
            <Card className="p-12 text-center text-xs text-slate-400">
              Building interactive memory topology...
            </Card>
          ) : (
            <MemoryGraphCanvas
              nodes={nodes}
              edges={edges}
              onOpenIncident={(id) => navigate(`/dashboard/investigation/${id}`)}
              onOpenRunbook={() => navigate('/dashboard/runbooks')}
            />
          )}
        </TabsContent>

        <TabsContent value="finder" className="mt-3">
          <SimilarIncidentFinder onSelectRunbook={() => navigate('/dashboard/runbooks')} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
