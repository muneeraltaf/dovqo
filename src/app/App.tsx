import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth } from '../components/auth/RequireAuth'
import { AppShell } from '../components/layout/AppShell'
import { AuthPage } from '../pages/AuthPage'
import { DashboardPage } from '../pages/DashboardPage'
import { SettingsPage } from '../pages/SettingsPage'
import { AllTasksPage } from '../pages/my-tasks/AllTasksPage'
import { ArchivedTasksPage } from '../pages/my-tasks/ArchivedTasksPage'
import { CompletedTasksPage } from '../pages/my-tasks/CompletedTasksPage'
import { OverdueTasksPage } from '../pages/my-tasks/OverdueTasksPage'
import { PendingTasksPage } from '../pages/my-tasks/PendingTasksPage'
import { AllTeamTasksPage } from '../pages/team/AllTeamTasksPage'
import { AssignedToMePage } from '../pages/team/AssignedToMePage'
import { CreatedByMePage } from '../pages/team/CreatedByMePage'
import { InvitationsPage } from '../pages/team/InvitationsPage'
import { MembersPage } from '../pages/team/MembersPage'
import { TeamOverviewPage } from '../pages/team/TeamOverviewPage'
import { AppProviders } from './providers/AppProviders'

export default function App() {
  return (
    <AppProviders>
      <BrowserRouter>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/my-tasks/all" element={<AllTasksPage />} />
            <Route path="/my-tasks/pending" element={<PendingTasksPage />} />
            <Route path="/my-tasks/overdue" element={<OverdueTasksPage />} />
            <Route path="/my-tasks/completed" element={<CompletedTasksPage />} />
            <Route path="/my-tasks/archived" element={<ArchivedTasksPage />} />
            <Route path="/team/overview" element={<TeamOverviewPage />} />
            <Route path="/team/tasks" element={<AllTeamTasksPage />} />
            <Route path="/team/assigned" element={<AssignedToMePage />} />
            <Route path="/team/created" element={<CreatedByMePage />} />
            <Route path="/team/members" element={<MembersPage />} />
            <Route path="/team/invitations" element={<InvitationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
          <Route path="*" element={<Navigate to="/auth" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProviders>
  )
}
