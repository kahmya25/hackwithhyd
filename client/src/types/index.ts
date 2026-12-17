export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type IncidentStatus = 'open' | 'investigating' | 'mitigated' | 'resolved';

export interface SuspectedRootCause {
  cause: string;
  probability: number;
  evidence: string;
  category: string;
}

export interface RecommendedSolution {
  id: string;
  action: string;
  supportingIncidentId: string;
  supportingIncidentTitle: string;
  whyItWorks: string;
  confidence: number;
  riskLevel: 'low' | 'medium' | 'high';
  status: 'pending' | 'accepted' | 'rejected' | 'completed';
  feedback?: string;
  commandPreview?: string;
  completedAt?: string;
}

export interface SimilarIncidentMatch {
  incidentId: string;
  title: string;
  affectedService: string;
  severity: Severity;
  similarity: number;
  logPatternScore: number;
  serviceScore: number;
  semanticScore: number;
  rootCause: string;
  resolutionSummary: string;
  resolutionMinutes: number;
  wasSuccessful: boolean;
  linkedRunbookIds: string[];
  resolutionStepsTried: Array<{ step: string; outcome: string; notes?: string }>;
  createdAt: string;
}

export interface TimelineEvent {
  id: string;
  incidentId: string;
  timestamp: string;
  actor: string;
  actorType: 'ai' | 'engineer' | 'system';
  eventType: string;
  title: string;
  detail: string;
  metadata?: Record<string, unknown>;
}

export interface RunbookStep {
  id: string;
  title: string;
  description: string;
  command: string;
  riskLevel: 'low' | 'medium' | 'high';
  requiresApproval: boolean;
}

export interface Runbook {
  id: string;
  title: string;
  service: string;
  category: string;
  description: string;
  steps: RunbookStep[];
  linkedRootCauses: string[];
  successRate: number;
  timesUsed: number;
  avgDurationMins: number;
  updatedAt?: string;
}

export interface Incident {
  id: string;
  workspace: string;
  title: string;
  description: string;
  errorLogs: string;
  affectedService: string;
  severity: Severity;
  status: IncidentStatus;
  assignedEngineer: string;
  aiStatus: string;
  confidenceScore: number;
  detectedSymptoms: string[];
  aiAnalysis: {
    summary?: string;
    reasoningTrace?: string[];
    evidenceSummary?: string;
    modelUsed?: string;
  };
  suspectedRootCauses: SuspectedRootCause[];
  recommendedSolutions: RecommendedSolution[];
  similarIncidents: SimilarIncidentMatch[];
  linkedRunbookIds: string[];
  rootCause: string;
  resolutionSummary: string;
  resolutionStepsTried: Array<{ step: string; outcome: string; notes?: string }>;
  resolutionMinutes: number | null;
  fixSuccessful: boolean | null;
  isHistorical: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  timeline?: TimelineEvent[];
  linkedRunbooks?: Runbook[];
}

export interface PostMortem {
  id: string;
  incidentId: string;
  title: string;
  service: string;
  severity: Severity;
  author: string;
  summary: string;
  rootCause: string;
  whatWorked: string[];
  whatFailed: string[];
  actionItems: Array<{ id: string; task: string; owner: string; status: string }>;
  lessonsLearned: string;
  committedToMemory: boolean;
  createdAt: string;
}

export interface MemoryGraphNode {
  id: string;
  label: string;
  type: 'incident' | 'service' | 'root_cause' | 'runbook';
  severity?: Severity;
  status?: IncidentStatus;
  service?: string;
  meta: Record<string, unknown>;
}

export interface MemoryGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: string;
}

export interface OverviewAnalytics {
  kpis: {
    totalIncidents: number;
    activeIncidents: number;
    resolvedIncidents: number;
    avgResolutionMinutes: number;
    memoryKnowledgeSize: number;
  };
  severityDistribution: Array<{ name: string; key: string; value: number; color: string }>;
  trendsOverTime: Array<{ period: string; incidents: number; resolved: number; mttr: number }>;
  mostAffectedServices: Array<{ service: string; total: number; active: number }>;
  recentActivity: Array<{
    id: string;
    incidentId: string;
    timestamp: string;
    actor: string;
    actorType: string;
    eventType: string;
    title: string;
    detail: string;
    service: string;
    severity: Severity;
  }>;
  rootCausePatterns: Array<{
    category: string;
    count: number;
    trend: string;
    avgMttr: number;
    service: string;
  }>;
  aiInsights: Array<{
    id: string;
    title: string;
    detail: string;
    impact: string;
    type: string;
  }>;
}

export interface SettingsConfig {
  aiProvider: 'deterministic' | 'openai' | 'gemini' | 'custom';
  aiBaseUrl: string;
  aiModel: string;
  aiEmbeddingModel: string;
  hasApiKey: boolean;
  maskedApiKey: string;
  similarityThreshold: number;
  requireHumanApproval: boolean;
  qdrantUrl: string;
  chromaUrl: string;
}
