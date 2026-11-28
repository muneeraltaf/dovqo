import { NavLink, useNavigate } from 'react-router-dom'
import {
  Archive,
  CheckCircle2,
  ChevronsUpDown,
  Clock3,
  LayoutDashboard,
  ListTodo,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../../app/providers/AuthProvider'
import { useTaskData } from '../../app/providers/TasksProvider'
import { useTeam } from '../../app/providers/TeamProvider'
import { useWorkspace } from '../../app/providers/WorkspaceProvider'
import { getTaskStats } from '../../lib/taskFilters'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  count?: number
  end?: boolean
}

export function Sidebar() {
  const navigate = useNavigate()
  const { workspace, setWorkspace, sidebarCollapsed, toggleSidebar, mobileNavOpen, setMobileNavOpen } = useWorkspace()
  const { tasks } = useTaskData()
  const { user } = useAuth()
  const team = useTeam()
  const stats = getTaskStats(tasks.filter((task) => task.workspace === 'personal'))
  const isPersonal = workspace === 'personal'

  const personalItems: NavItem[] = [
    { to: '/my-tasks/all', label: 'All Tasks', icon: ListTodo, count: stats.total },
    { to: '/my-tasks/pending', label: 'Pending', icon: Clock3, count: stats.pending },
    { to: '/my-tasks/overdue', label: 'Overdue', icon: Clock3, count: stats.overdue },
    { to: '/my-tasks/completed', label: 'Completed', icon: CheckCircle2, count: stats.completed },
    { to: '/my-tasks/archived', label: 'Archived', icon: Archive, count: stats.archived },
  ]

  const teamItems: NavItem[] = [
    { to: '/team/overview', label: 'Team Overview', icon: Users },
    { to: '/team/tasks', label: 'All Team Tasks', icon: ListTodo },
    { to: '/team/assigned', label: 'Assigned to Me', icon: UserRound },
    { to: '/team/created', label: 'Created by Me', icon: CheckCircle2 },
    { to: '/team/members', label: 'Members', icon: Users },
    { to: '/team/invitations', label: 'Invitations', icon: Mail },
  ]

  function renderItem(item: NavItem) {
    const Icon = item.icon
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        title={sidebarCollapsed ? item.label : undefined}
        className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`}
        onClick={() => setMobileNavOpen(false)}
      >
        <Icon size={18} />
        {!sidebarCollapsed && (
          <>
            <span>{item.label}</span>
            {item.count !== undefined && item.count > 0 && <em>{item.count}</em>}
          </>
        )}
      </NavLink>
    )
  }

  return (
    <>
      <div
        className="sidebar-scrim"
        data-open={mobileNavOpen}
        onClick={() => setMobileNavOpen(false)}
        aria-hidden="true"
      />
      <aside className={`sidebar ${sidebarCollapsed ? 'sidebar--collapsed' : ''} ${mobileNavOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar-head">
          <NavLink to="/dashboard" className="brand" onClick={() => setMobileNavOpen(false)}>
            <span className="brand-mark"><CheckCircle2 size={18} /></span>
            {!sidebarCollapsed && <span>dovqo.</span>}
          </NavLink>
          <button className="sidebar-collapse" type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button className="sidebar-mobile-close" type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <div className="workspace-switcher">
          <button
            type="button"
            className={workspace === 'personal' ? 'is-active' : ''}
            aria-label="Personal workspace"
            aria-pressed={workspace === 'personal'}
            onClick={() => { setWorkspace('personal'); navigate('/my-tasks/all'); setMobileNavOpen(false) }}
          >
            <UserRound size={15} />
            {!sidebarCollapsed && 'Personal'}
          </button>
          <button
            type="button"
            className={workspace === 'team' ? 'is-active' : ''}
            aria-label="Team workspace"
            aria-pressed={workspace === 'team'}
            onClick={() => { setWorkspace('team'); navigate('/team/overview'); setMobileNavOpen(false) }}
          >
            <Users size={15} />
            {!sidebarCollapsed && 'Team'}
          </button>
          {!sidebarCollapsed && <ChevronsUpDown size={14} className="switcher-icon" />}
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {isPersonal ? (
            <>
              {!sidebarCollapsed && <p className="sidebar-label">Overview</p>}
              <NavLink to="/dashboard" end className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`} onClick={() => setMobileNavOpen(false)} title={sidebarCollapsed ? 'Dashboard' : undefined}>
                <LayoutDashboard size={18} />
                {!sidebarCollapsed && <span>Dashboard</span>}
              </NavLink>

              {!sidebarCollapsed && <p className="sidebar-label">My Tasks</p>}
              {personalItems.map(renderItem)}
            </>
          ) : (
            <>
              {!sidebarCollapsed && <p className="sidebar-label">Team Workspace</p>}
              {!sidebarCollapsed && (
                <select
                  className="team-select"
                  value={team.currentTeamId ?? ''}
                  onChange={(event) => team.setCurrentTeamId(event.target.value || null)}
                  aria-label="Select team workspace"
                >
                  {team.teams.length === 0 && <option value="">No workspace yet</option>}
                  {team.teams.map((teamWorkspace) => (
                    <option key={teamWorkspace.id} value={teamWorkspace.id}>{teamWorkspace.name}</option>
                  ))}
                </select>
              )}
              {teamItems.map(renderItem)}
            </>
          )}
        </nav>

        <div className="sidebar-foot">
          {!sidebarCollapsed && user && (
            <div className="sidebar-user">
              <span className="sidebar-user-name">{user.name}</span>
              <small>{user.email}</small>
            </div>
          )}
          <NavLink to="/settings" className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`} onClick={() => setMobileNavOpen(false)} title={sidebarCollapsed ? 'Settings' : undefined}>
            <Settings size={18} />
            {!sidebarCollapsed && <span>Settings</span>}
          </NavLink>
        </div>
      </aside>
    </>
  )
}
