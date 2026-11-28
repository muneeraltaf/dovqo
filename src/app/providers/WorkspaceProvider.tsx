import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Workspace } from '../../types/task'

const WORKSPACE_KEY = 'todo-app.workspace.v1'

interface WorkspaceContextValue {
  workspace: Workspace
  setWorkspace: (workspace: Workspace) => void
  sidebarCollapsed: boolean
  toggleSidebar: () => void
  mobileNavOpen: boolean
  setMobileNavOpen: (open: boolean) => void
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

function getStoredWorkspace(): Workspace {
  try {
    return localStorage.getItem(WORKSPACE_KEY) === 'team' ? 'team' : 'personal'
  } catch {
    return 'personal'
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace>(getStoredWorkspace)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_KEY, workspace)
    } catch {
      // Ignore storage failures.
    }
  }, [workspace])

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      setWorkspace,
      sidebarCollapsed,
      toggleSidebar: () => setSidebarCollapsed((current) => !current),
      mobileNavOpen,
      setMobileNavOpen,
    }),
    [workspace, sidebarCollapsed, mobileNavOpen],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext)
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return context
}
