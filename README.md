# ResolveIQ — AI-Powered Incident Intelligence & Persistent Memory

ResolveIQ is an enterprise incident intelligence and response platform that solves repeated outage investigations by storing symptoms, root causes, successful/failed remediation steps, runbooks, and post-mortems in persistent organizational memory.

## Features

- **Landing Page**: Product showcase with animated incident-to-memory trace simulation and system architecture overview.
- **Operations Overview**: KPIs, incident trends & MTTR chart, severity distribution, affected services, recurring root causes, and AI-generated operational insights.
- **Live Incident Management & History**: Filterable incident table, incident creation modal that triggers instant AI investigation, and historical memory archive.
- **AI Investigation Workbench**: 10-part workspace featuring error logs, detected symptoms, AI reasoning trace, ranked root causes, similar historical matches, human-gated recommendations (Accept / Reject / Mark Step Complete), interactive runbook checklists, timeline, investigation notes, and Resolve & Commit to Memory flow.
- **Similar Incident Finder**: Multi-factor retrieval across semantic embeddings, log signature overlap, and service topology.
- **Visual Memory Explorer**: Interactive knowledge graph connecting services, incidents, root causes, and runbooks + live semantic vector search.
- **Runbooks & Post-Mortems**: Operational runbook library and AI-generated blameless post-mortems that reinforce persistent memory.
- **Configurable AI Engine**: Works 100% offline with deterministic semantic vectors & SRE reasoning, or connects to OpenAI / Gemini / custom OpenAI-compatible APIs via server-side settings.

## Running Locally

```bash
npm run install:all
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000`
