import type { ReactNode } from 'react'
import { AuthProvider } from './AuthProvider'
import { TeamProvider } from './TeamProvider'
import { TasksProvider } from './TasksProvider'
import { ThemeProvider } from './ThemeProvider'
import { WorkspaceProvider } from './WorkspaceProvider'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ThemeProvider>
        <WorkspaceProvider>
          <TeamProvider>
            <TasksProvider>{children}</TasksProvider>
          </TeamProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    </AuthProvider>
  )
}
