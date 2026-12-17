import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrainCircuit, Search } from 'lucide-react';
import { api } from '@/lib/api';
import type { Incident } from '@/types';
import { Card, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { InvestigationWorkspace } from '@/components/investigation/InvestigationWorkspace';
import { SimilarIncidentFinder } from '@/components/investigation/SimilarIncidentFinder';

export function InvestigationPage() {
  const { incidentId } = useParams<{ incidentId?: string }>();
  const navigate = useNavigate();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [activeIncident, setActiveIncident] = useState<Incident | null>(null);
  const [tab, setTab] = useState('workspace');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getIncidents().then((list) => {
      setIncidents(list);
      const targetId = incidentId || list.find((i) => i.status !== 'resolved')?.id || list[0]?.id;
      if (targetId) {
        loadDetail(targetId);
      } else {
        setLoading(false);
      }
    });
  }, [incidentId]);

  async function loadDetail(id: string) {
    setLoading(true);
    try {
      const detail = await api.getIncident(id);
      setActiveIncident(detail);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Incident Switcher & Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-white">
            <BrainCircuit className="h-5 w-5 text-cyan-400" />
            AI Investigation Workbench
          </h1>
          <select
            value={activeIncident?.id || ''}
            onChange={(e) => navigate(`/dashboard/investigation/${e.target.value}`)}
            className="h-9 rounded-lg border border-slate-800 bg-[#0B1222] px-3 text-xs font-medium text-slate-200 focus:border-cyan-500/50 focus:outline-none"
            aria-label="Select incident to investigate"
          >
            {incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} — {inc.title.slice(0, 56)} ({inc.status})
              </option>
            ))}
          </select>
        </div>

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="workspace">
              <BrainCircuit className="h-3.5 w-3.5" />
              Investigation Workspace
            </TabsTrigger>
            <TabsTrigger value="similar">
              <Search className="h-3.5 w-3.5" />
              Similar Incident Finder
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {loading ? (
        <Card className="p-12 text-center text-xs text-slate-400">
          Loading AI investigation workspace & historical memory...
        </Card>
      ) : !activeIncident ? (
        <Card className="p-12 text-center text-xs text-slate-500">
          No incident selected.
        </Card>
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsContent value="workspace">
            <InvestigationWorkspace
              incident={activeIncident}
              onUpdated={(updated) => setActiveIncident(updated)}
              onOpenSimilarTab={() => setTab('similar')}
              onNavigateRunbook={() => navigate('/dashboard/runbooks')}
            />
          </TabsContent>
          <TabsContent value="similar">
            <SimilarIncidentFinder
              activeIncident={activeIncident}
              onSelectRunbook={() => navigate('/dashboard/runbooks')}
            />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
