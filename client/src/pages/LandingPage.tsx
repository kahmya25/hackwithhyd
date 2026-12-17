import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BrainCircuit,
  Database,
  ShieldCheck,
  Sparkles,
  GitBranch,
  Terminal,
  CheckCircle2,
  BookOpenCheck,
  Layers,
  Cpu,
  Clock,
} from 'lucide-react';
import { ResolveIQLogo } from '@/components/layout/ResolveIQLogo';
import { Button } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';

const SIM_STEPS = [
  {
    step: '01',
    tag: 'INGEST',
    title: 'payment-service HTTP 500 Spike Detected',
    detail: 'HikariPool-1 - Connection is not available, request timed out after 30002ms',
    accent: 'text-red-400 border-red-500/30 bg-red-500/10',
  },
  {
    step: '02',
    tag: 'VECTOR MEMORY',
    title: 'Matched 3 Historical Incidents in 42ms',
    detail: 'INC-102 (94% similarity) • INC-087 (86% similarity) • INC-061 (73% similarity)',
    accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10',
  },
  {
    step: '03',
    tag: 'SYNTHESIS',
    title: 'Root Cause: PostgreSQL Idle-in-Transaction Pool Saturation',
    detail: 'Linked Runbook RB-01 (96% fix rate) • Confidence: 93% • Risk: Medium',
    accent: 'text-violet-300 border-violet-500/30 bg-violet-500/10',
  },
  {
    step: '04',
    tag: 'HUMAN GATE',
    title: 'SRE Approved Remediation & Committed Post-Mortem',
    detail: 'Resolved in 14m (68% faster than baseline) • Organizational memory reinforced',
    accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((prev) => (prev + 1) % SIM_STEPS.length);
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#050811] text-slate-100 bg-enterprise-grid">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#050811]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <ResolveIQLogo />
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-400">
            <a href="#features" className="hover:text-white transition-colors">Capabilities</a>
            <a href="#workflow" className="hover:text-white transition-colors">How It Works</a>
            <a href="#architecture" className="hover:text-white transition-colors">Architecture</a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/dashboard/investigation/INC-148')}
              className="hidden sm:inline-flex"
            >
              Live Demo Incident
            </Button>
            <Button size="sm" onClick={() => navigate('/dashboard')}>
              Launch Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-24">
        <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[420px] w-[760px] rounded-full bg-cyan-500/10 blur-[120px]" />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              Persistent Organizational Incident Memory
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Your Incidents <br />
              <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-violet-400 bg-clip-text text-transparent">
                Have a Memory.
              </span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-300">
              Engineering teams waste hours re-investigating production outages they already solved months ago. ResolveIQ indexes every root cause, failed attempt, runbook, and post-mortem into semantic memory—turning past incidents into instant, evidence-backed remediation.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button size="lg" onClick={() => navigate('/dashboard')}>
                Launch Dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                size="lg"
                variant="secondary"
                onClick={() => navigate('/dashboard/investigation/INC-148')}
              >
                <BrainCircuit className="h-4 w-4 text-cyan-400" />
                Inspect Live AI Investigation
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-6">
              <div>
                <div className="font-mono text-xl font-bold text-white">94%</div>
                <div className="text-xs text-slate-400">Pattern Recall Accuracy</div>
              </div>
              <div>
                <div className="font-mono text-xl font-bold text-cyan-400">-47%</div>
                <div className="text-xs text-slate-400">Mean Time to Resolve</div>
              </div>
              <div>
                <div className="font-mono text-xl font-bold text-emerald-400">100%</div>
                <div className="text-xs text-slate-400">Human-Approved Actions</div>
              </div>
            </div>
          </motion.div>

          {/* Animated Incident Intelligence Visualization */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="surface-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
                  <span className="ml-2 font-mono text-xs text-slate-400">
                    resolveiq-agent://live-memory-trace
                  </span>
                </div>
                <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-300 border border-cyan-500/30">
                  LIVE SIMULATION
                </span>
              </div>

              <div className="space-y-2.5">
                {SIM_STEPS.map((s, idx) => {
                  const isActive = idx === activeStep;
                  const isDone = idx < activeStep;
                  return (
                    <button
                      key={s.step}
                      onClick={() => setActiveStep(idx)}
                      className={cn(
                        'w-full rounded-xl border p-3.5 text-left transition-all duration-300',
                        isActive
                          ? 'border-cyan-500/50 bg-[#0B152B] shadow-glow-cyan'
                          : isDone
                          ? 'border-slate-800 bg-[#070C17]/80 opacity-85'
                          : 'border-slate-800/60 bg-[#070C17]/50 opacity-55'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-500">
                            {s.step}
                          </span>
                          <span
                            className={cn(
                              'rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
                              s.accent
                            )}
                          >
                            {s.tag}
                          </span>
                        </div>
                        {isActive && (
                          <span className="flex items-center gap-1 text-[10px] text-cyan-400 font-mono">
                            <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-ping" />
                            PROCESSING
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 text-xs font-semibold text-white">{s.title}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">{s.detail}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Capabilities / Features Section */}
      <section id="features" className="border-t border-slate-800/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-400">
              Enterprise Incident Intelligence
            </span>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Built for on-call reality, not generic chat.
            </h2>
            <p className="text-sm text-slate-400">
              Every recommendation is grounded in historical evidence, explicit confidence scores, and human-approved safety controls.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Database,
                title: 'Persistent Incident Memory',
                desc: 'Stores symptoms, root causes, failed attempts, and verified fixes as semantic vectors across every service.',
                color: 'text-cyan-400',
              },
              {
                icon: BrainCircuit,
                title: 'Evidence-Backed Triage',
                desc: 'Explains why a root cause is suspected by linking exact historical matches with similarity breakdowns.',
                color: 'text-blue-400',
              },
              {
                icon: ShieldCheck,
                title: 'Human-Gated Execution',
                desc: 'Classifies risk levels on every action and enforces explicit engineer approval before production changes.',
                color: 'text-emerald-400',
              },
              {
                icon: BookOpenCheck,
                title: 'Closed-Loop Post-Mortems',
                desc: 'Automatically drafts blameless post-mortems and feeds confirmed lessons directly back into memory.',
                color: 'text-violet-400',
              },
            ].map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.title} className="surface-card rounded-xl p-5 space-y-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/70 bg-slate-800/60">
                    <Icon className={cn('h-4 w-4', f.color)} />
                  </div>
                  <h3 className="text-sm font-semibold text-white">{f.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="border-t border-slate-800/70 bg-[#070C17]/60 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-400">
              How It Works
            </span>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              From alert storm to verified fix in four stages.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-4">
            {[
              {
                num: '01',
                title: 'Ingest & Extract',
                desc: 'Capture incident title, service metadata, and raw error logs to extract symptom signatures.',
                icon: Terminal,
              },
              {
                num: '02',
                title: 'Semantic Memory Lookup',
                desc: 'Score cosine vector similarity, log pattern overlap, and service topology against past outages.',
                icon: Layers,
              },
              {
                num: '03',
                title: 'Synthesize & Rank',
                desc: 'Generate ranked root causes, confidence scores, risk-tagged actions, and linked runbooks.',
                icon: Cpu,
              },
              {
                num: '04',
                title: 'Approve & Reinforce',
                desc: 'Engineers accept or reject steps, resolve the incident, and commit lessons back to memory.',
                icon: CheckCircle2,
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="rounded-xl border border-slate-800 bg-[#0B1222] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-cyan-400">STEP {step.num}</span>
                    <Icon className="h-4 w-4 text-slate-400" />
                  </div>
                  <h3 className="text-sm font-semibold text-white">{step.title}</h3>
                  <p className="text-xs leading-relaxed text-slate-400">{step.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Architecture Overview */}
      <section id="architecture" className="border-t border-slate-800/70 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2 mb-10">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-violet-400">
              System Architecture
            </span>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              Deterministic-first AI with configurable LLM & Vector Memory.
            </h2>
          </div>

          <div className="surface-panel rounded-2xl p-6">
            <div className="grid gap-4 lg:grid-cols-4 items-stretch">
              <div className="rounded-xl border border-slate-800 bg-[#070C17] p-4 space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase text-slate-400">
                  Layer 01 • Client Workbench
                </div>
                <div className="text-sm font-semibold text-white">React + TypeScript + Recharts</div>
                <p className="text-xs text-slate-400">
                  AI Investigation Workspace, Visual Memory Graph, Runbook Checklists & Live Triage.
                </p>
              </div>

              <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase text-blue-400">
                  Layer 02 • Control Plane
                </div>
                <div className="text-sm font-semibold text-white">Node.js + Express REST API</div>
                <p className="text-xs text-slate-400">
                  Server-side AI orchestration, API key isolation, audit timeline logging, and human safety gates.
                </p>
              </div>

              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase text-cyan-400">
                  Layer 03 • Intelligence Engine
                </div>
                <div className="text-sm font-semibold text-white">Hybrid Embeddings + LLM</div>
                <p className="text-xs text-slate-400">
                  Supports OpenAI, Gemini, or custom endpoints with zero-key deterministic semantic fallback.
                </p>
              </div>

              <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-2">
                <div className="font-mono text-[10px] font-semibold uppercase text-violet-400">
                  Layer 04 • Persistent Memory
                </div>
                <div className="text-sm font-semibold text-white">SQLite Vector & Graph Store</div>
                <p className="text-xs text-slate-400">
                  Stores incidents, embeddings, runbooks, and committed post-mortems with instant cosine retrieval.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#050811] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <ResolveIQLogo size="sm" />
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <GitBranch className="h-3.5 w-3.5" /> Persistent Incident Memory v1.0
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> Human-in-the-Loop SRE Platform
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={() => navigate('/dashboard')}>
            Open Console
          </Button>
        </div>
      </footer>
    </div>
  );
}
