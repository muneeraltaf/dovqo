import type { ReactNode } from 'react'
import { AuthProvider } from './AuthProvider'
import { TeamProvider } from './TeamProvider'
import { TasksProvider } from './TasksProvider'
import { ThemeProvider } from './ThemeProvider'
import { WorkspaceProvider } from './WorkspaceProvider'
import { IntelligentModeProvider } from './IntelligentModeProvider'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ThemeProvider>
        <WorkspaceProvider>
          <IntelligentModeProvider>
            <TeamProvider>
              <TasksProvider>{children}</TasksProvider>
            </TeamProvider>
          </IntelligentModeProvider>
        </WorkspaceProvider>
      </ThemeProvider>
    </AuthProvider>
  )
}
