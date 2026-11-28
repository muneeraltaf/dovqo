import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useWorkspace } from '../../app/providers/WorkspaceProvider'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

export function AppShell() {
  const { pathname } = useLocation()
  const { sidebarCollapsed, setMobileNavOpen, setWorkspace } = useWorkspace()

  useEffect(() => {
    setMobileNavOpen(false)
  }, [pathname, setMobileNavOpen])

  useEffect(() => {
    if (pathname === '/dashboard' || pathname.startsWith('/my-tasks/')) {
      setWorkspace('personal')
    } else if (pathname.startsWith('/team/')) {
      setWorkspace('team')
    }
  }, [pathname, setWorkspace])

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'app-shell--collapsed' : ''}`}>
      <Sidebar />
      <div className="app-main">
        <Topbar />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
