import type {
  Incident,
  MemoryGraphEdge,
  MemoryGraphNode,
  OverviewAnalytics,
  PostMortem,
  Runbook,
  SettingsConfig,
  SimilarIncidentMatch,
} from '@/types';

const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed with status ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getIncidents: (params?: Record<string, string>) => {
    const qs = params ? new URLSearchParams(params).toString() : '';
    return request<Incident[]>(`/incidents${qs ? `?${qs}` : ''}`);
  },

  getIncident: (id: string) => request<Incident>(`/incidents/${encodeURIComponent(id)}`),

  createIncident: (payload: {
    title: string;
    description: string;
    errorLogs: string;
    affectedService: string;
    severity: string;
    assignedEngineer?: string;
    workspace?: string;
  }) => request<Incident>('/incidents', { method: 'POST', body: JSON.stringify(payload) }),

  reinvestigateIncident: (id: string) =>
    request<Incident>(`/incidents/${encodeURIComponent(id)}/investigate`, { method: 'POST' }),

  actOnRecommendation: (
    incidentId: string,
    recId: string,
    payload: { action: 'accepted' | 'rejected' | 'completed'; feedback?: string; actor?: string }
  ) =>
    request<{ ok: boolean; recommendedSolutions: Incident['recommendedSolutions']; status: Incident['status'] }>(
      `/incidents/${encodeURIComponent(incidentId)}/recommendations/${encodeURIComponent(recId)}`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  addNote: (incidentId: string, note: string, actor?: string) =>
    request(`/incidents/${encodeURIComponent(incidentId)}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note, actor }),
    }),

  resolveIncident: (
    incidentId: string,
    payload: {
      rootCause: string;
      resolutionSummary: string;
      fixSuccessful: boolean;
      resolutionMinutes?: number;
      createPostMortem?: boolean;
    }
  ) =>
    request<{ incident: Incident; postMortemId: string | null }>(
      `/incidents/${encodeURIComponent(incidentId)}/resolve`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  findSimilarIncidents: (payload: {
    incidentId?: string;
    title?: string;
    description?: string;
    errorLogs?: string;
    affectedService?: string;
    limit?: number;
  }) =>
    request<{ queryIncidentId: string | null; matches: SimilarIncidentMatch[] }>('/memory/similar', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  queryMemory: (query: string, service = '') =>
    request<{ query: string; vectorDimensions: number; matches: SimilarIncidentMatch[] }>('/memory/query', {
      method: 'POST',
      body: JSON.stringify({ query, service }),
    }),

  getMemoryGraph: () =>
    request<{
      nodes: MemoryGraphNode[];
      edges: MemoryGraphEdge[];
      stats: { totalNodes: number; totalEdges: number; incidentNodes: number; runbookNodes: number };
    }>('/memory/graph'),

  getRunbooks: () => request<Runbook[]>('/runbooks'),
  createRunbook: (payload: {
    title: string;
    service: string;
    category: string;
    description: string;
    steps: Array<{ title: string; description: string; command: string; riskLevel: string; requiresApproval: boolean }>;
  }) => request<Runbook>('/runbooks', { method: 'POST', body: JSON.stringify(payload) }),

  getPostMortems: () => request<PostMortem[]>('/postmortems'),
  generatePostMortem: (incidentId: string) =>
    request<PostMortem>(`/postmortems/generate/${encodeURIComponent(incidentId)}`, { method: 'POST' }),
  toggleCommitPostMortem: (id: string) =>
    request<PostMortem>(`/postmortems/${encodeURIComponent(id)}/commit`, { method: 'POST' }),

  getOverviewAnalytics: (workspace = 'all') =>
    request<OverviewAnalytics>(`/analytics/overview?workspace=${encodeURIComponent(workspace)}`),

  getDeepAnalytics: () =>
    request<{
      summary: {
        memoryReuseRate: number;
        recommendationAcceptanceRate: number;
        avgConfidenceScore: number;
        hoursSavedThisQuarter: number;
      };
      mttrComparison: Array<{ month: string; withoutMemory: number; withResolveIQ: number }>;
      memoryReuseTrend: Array<{ month: string; reuseRate: number; accuracy: number }>;
      runbookEffectiveness: Array<{
        id: string;
        title: string;
        service: string;
        success_rate: number;
        times_used: number;
        avg_duration_mins: number;
      }>;
    }>('/analytics/deep'),

  getSettings: () => request<SettingsConfig>('/settings'),
  updateSettings: (payload: Partial<SettingsConfig> & { aiApiKey?: string }) =>
    request<SettingsConfig>('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  testAI: () => request<{ ok: boolean; mode: string; message: string }>('/settings/test-ai', { method: 'POST' }),
  resetDemo: () => request<{ ok: boolean; message: string }>('/settings/reset-demo', { method: 'POST' }),
};
