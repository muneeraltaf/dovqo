import { LogOut, Menu } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/providers/AuthProvider'
import { useWorkspace } from '../../app/providers/WorkspaceProvider'
import { Avatar } from '../ui/Avatar'

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/my-tasks/all': 'All Tasks',
  '/my-tasks/pending': 'Pending',
  '/my-tasks/overdue': 'Overdue',
  '/my-tasks/completed': 'Completed',
  '/my-tasks/archived': 'Archived',
  '/team/overview': 'Team Overview',
  '/team/tasks': 'All Team Tasks',
  '/team/assigned': 'Assigned to Me',
  '/team/created': 'Created by Me',
  '/team/members': 'Members',
  '/team/invitations': 'Invitations',
  '/settings': 'Settings',
}

export function Topbar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { workspace, setMobileNavOpen } = useWorkspace()
  const { user, logout } = useAuth()
  const title = pageTitles[pathname] ?? 'Dovqo'

  function handleLogout() {
    logout()
    navigate('/auth', { replace: true })
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="mobile-menu" type="button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation">
          <Menu size={20} />
        </button>
        <div className="breadcrumb">
          <span>{workspace === 'team' ? 'Team Workspace' : 'My Tasks'}</span>
          <span className="breadcrumb-sep">/</span>
          <strong>{title}</strong>
        </div>
      </div>

      <div className="topbar-right">
        <span className="local-badge">Local demo</span>
        {user && (
          <>
            <span className="topbar-user">{user.name}</span>
            <Avatar name={user.name} size="sm" />
            <button className="topbar-icon" type="button" onClick={handleLogout} aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
