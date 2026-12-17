import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { LandingPage } from '@/pages/LandingPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { IncidentsPage } from '@/pages/IncidentsPage';
import { InvestigationPage } from '@/pages/InvestigationPage';
import { MemoryExplorerPage } from '@/pages/MemoryExplorerPage';
import { RunbooksPage } from '@/pages/RunbooksPage';
import { PostMortemsPage } from '@/pages/PostMortemsPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  const [workspace, setWorkspace] = useState('All Workspaces');

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route
          path="/dashboard"
          element={<DashboardLayout workspace={workspace} onWorkspaceChange={setWorkspace} />}
        >
          <Route index element={<OverviewPage workspace={workspace} />} />
          <Route
            path="incidents"
            element={<IncidentsPage mode="live" workspace={workspace} />}
          />
          <Route
            path="history"
            element={<IncidentsPage mode="history" workspace={workspace} />}
          />
          <Route path="investigation" element={<InvestigationPage />} />
          <Route path="investigation/:incidentId" element={<InvestigationPage />} />
          <Route path="memory" element={<MemoryExplorerPage />} />
          <Route path="runbooks" element={<RunbooksPage />} />
          <Route path="postmortems" element={<PostMortemsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
